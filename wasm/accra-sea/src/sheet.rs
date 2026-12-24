//! The surf's own mesh (surfMesh.wgsl): the open sea's grid has cells of metres from a hundred metres off, a breaking wave's
//! front is one. A strip a wave, laid along the shore round the camera: its rows gather at the wave's crest, over the lip
//! and under it, and thin out over the trough between two waves. What is drawn of it, and how finely: lod.rs.

/// a strip's rows: behind the crest, over the top of the lip, back under it, down the hollow to its foot, and on to the next wave
/// (surfMesh.wgsl)
pub const BACK: usize = 20;
pub const TOP: usize = 9;
pub const UNDER: usize = 6;
pub const DOWN: usize = 10;
pub const AHEAD: usize = 19;
pub const ROWS: usize = BACK + TOP + UNDER + DOWN + AHEAD;
