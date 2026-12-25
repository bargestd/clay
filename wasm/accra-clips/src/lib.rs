//! The people's motions, kept once.
//!
//! What was stored before (until 25 Dec 2026): every frame of every clip, 30 a second, as each bone's matrix in the
//! model's space and then every bone's place again for each of the twelve other bodies: 2,160 bytes a frame, 6.5 MB of
//! download, 8.8 MB on the GPU and as much again beside it. What a clip is here:
//!
//!   parts     the hips, each leg, the trunk with the head, each arm. A part is its bones' turns against their parents'
//!             (so it fits whatever it hangs on), stored once and named by every clip that has it. A right limb is kept
//!             as the left one it mirrors, so the two sides, and a clip and its mirror, share.
//!   keys      a part has its own number of keys, evenly spaced, as few as hold it within the packer's tolerance: a
//!             limb that rests has one.
//!   numbers   whole steps of a size that moves the limb's end by a third of a millimetre at most, in as many bits as
//!             the part's own range needs, as they are or as what changes from key to key, whichever is less.
//!
//! What the bodies share is worked out, not stored: a body differs from the rig in where its joints are, so its rows are
//! made from the same turns by forward kinematics (rows.rs), once, at load, in a worker.
//!
//! Those who sit are an upper body and, apart from it, a pair of legs for each height of seat (seat.rs).
//!
//! pack.rs (native) makes the file from the baked clips; store.rs reads it; rows.rs makes the shader's rows; accra-phys
//! takes the turns as they are (its anim.rs).
pub mod look;
pub mod math;
#[cfg(feature = "module")]
pub mod module;
#[cfg(feature = "pack")]
pub mod pack;
pub mod rows;
pub mod seat;
pub mod store;
pub use store::{Clip, Local, Store};
