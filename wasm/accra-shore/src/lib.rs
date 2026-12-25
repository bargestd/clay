//! The shore's own work off the page (src/workers/shore.worker.ts; docs/research/sea-shore/CONTRACT.md).
//!
//! `outline`: the sand patches' map, which patch each texel round the camera lies in, how far its outline is and how
//! sharp the edge is there. The same file the grass worker's lawns are drawn by (one rasteriser for every drawn patch):
//! compiled in here, not copied.
//! `touches`: what the feet, hooves, paws and tyres have touched lately, from every worker that moves them.
//! `prints`: what they leave in the sand, for as long as it lasts.
//! `wash`: the sea running over them.
//! `boats`: the water that comes into a holed one, and whether she floats, wallows or goes down.
//! `laid`: what has gone into the water, cut up for the ripples' square.
//! `plunge`: a thing dropped into the water near the eye and lifted out again, and the drops off it.
//! `pool`: the water that moves round it.
//! `thing`: where the rain strikes a model and where water drips off it.
//! `runs`: how far up the last waves came.
//! `lines`: what is laid on it along a line drawn by hand: a wrack line and its rubbish, a track.
#[path = "../../accra-grass/src/turf.rs"]
pub mod outline;
// (the one reader of the sea block, the sea's own file: compiled in here, not copied)
#[path = "../../accra-sea/src/read.rs"]
pub mod read;
pub mod boats;
pub mod laid;
pub mod lines;
pub mod plunge;
pub mod pool;
pub mod prints;
pub mod runs;
pub mod touches;
pub mod wade;
pub mod splash;
pub mod thing;
pub mod wash;
