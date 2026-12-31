//! What the workers write for the audio thread (src/sound/bus.ts keeps the same numbers): engine records, one per
//! vehicle heard, and one-shots.

/// engine records: the street's first (wasm/accra-sim sound.rs), then the game's (src/workers/game.worker.ts)
pub const ENG_CAP: usize = 16;
pub const ENG_STREET: usize = 12;
pub const ENG_REC: usize = 12;
/// who it is (0: nobody; another number: someone else, heard from the start)
pub const E_ID: usize = 0;
/// its kind (the street's roles: K_SEDAN .. K_MOTO)
pub const E_KIND: usize = 1;
/// its own variety (24 bits)
pub const E_SEED: usize = 2;
/// m/s
pub const E_SPEED: usize = 3;
/// m/s² (the street's); with EF_RPM, the throttle 0 .. 1
pub const E_ACC: usize = 4;
/// with EF_RPM: the physics' revs and gear
pub const E_RPM: usize = 5;
pub const E_GEAR: usize = 6;
/// how far it is (m), from which side (-1 left .. 1 right of the view), how fast it goes away (m/s, negative: comes)
pub const E_DIST: usize = 7;
pub const E_PAN: usize = 8;
pub const E_RADIAL: usize = 9;
pub const E_FLAGS: usize = 10;
/// 0 .. 1: faded out towards the edge of what is heard
pub const E_FADE: usize = 11;

pub const EF_RPM: u32 = 1;
/// the player's own: its exhaust pops on a lift at high revs
pub const EF_OWN: u32 = 2;
/// engine off (it winds down; on again, it catches)
pub const EF_OFF: u32 = 4;
pub const EF_BRAKE: u32 = 8;

pub const K_SEDAN: u8 = 0;
pub const K_HATCH: u8 = 1;
pub const K_SUV: u8 = 2;
pub const K_PICKUP: u8 = 3;
pub const K_TROTRO: u8 = 4;
pub const K_TRUCK: u8 = 5;
pub const K_BUS: u8 = 6;
pub const K_MOTO: u8 = 7;
/// a railcar's diesel under its floor (wasm/accra-train sounds.rs)
pub const K_TRAIN: u8 = 8;

/// a one-shot: what, how hard (0 .. 1), how far, from which side, its variety, how long before it starts (s), what
/// the kind says (S_PARAM), and how long it goes on (s, for those that last: an argument)
pub const SHOT_REC: usize = 9;
pub const S_KIND: usize = 0;
pub const S_STRENGTH: usize = 1;
pub const S_DIST: usize = 2;
pub const S_PAN: usize = 3;
pub const S_SEED: usize = 4;
pub const S_DELAY: usize = 5;
pub const S_PARAM: usize = 6;
pub const S_SECS: usize = 7;
/// how much of it walls keep from the ear (0 .. 1: room.rs)
pub const S_BEHIND: usize = 8;
/// how many can arrive at once
pub const SHOT_Q: usize = 32;

/// a vehicle hit something (param: 0 the world, 1 a vehicle, 3 something loose)
pub const SH_CRASH: u8 = 1;
pub const SH_GLASS: u8 = 2;
/// a vehicle struck a person
pub const SH_BODY: u8 = 3;
/// a body met the ground
pub const SH_FALL: u8 = 4;
/// two hands on someone
pub const SH_SHOVE: u8 = 5;
/// feet scuffing
pub const SH_SCUFFLE: u8 = 6;
/// voices (param: the speaker's pitch, Hz: above 165 a woman's voice)
pub const SH_GRUNT: u8 = 7;
pub const SH_SHOUT: u8 = 8;
pub const SH_ARGUE: u8 = 9;
pub const SH_GASP: u8 = 10;
/// a metal pole knocked down (param: 1 a heavy one, a mast)
pub const SH_CLANG: u8 = 11;
/// a wooden kiosk, stall or board broken
pub const SH_WOOD: u8 = 12;
/// a tree struck
pub const SH_LEAVES: u8 = 13;
/// an engine started (param: the kind)
pub const SH_STARTER: u8 = 14;
/// a vehicle's door (param: 1 its latch as it opens, else its slam)
pub const SH_DOOR: u8 = 15;
/// a horn (param: 0 a car's, 1 a lorry's or bus's, 2 an okada's, 3 a trotro's)
pub const SH_HORN: u8 = 16;
/// someone walked into someone
pub const SH_BUMP: u8 = 17;
/// something small into water: a float, a nibble (param: 0 .. 1 how big, for its pitch, as the next)
pub const SH_PLOP: u8 = 18;
/// into water with a splash (param: 0 .. 1 a hand, a fish; 1 .. 2 a body, a hull)
pub const SH_SPLASH: u8 = 19;
/// a rod swung
pub const SH_CAST: u8 = 20;
/// a fishing line breaking
pub const SH_SNAP: u8 = 21;
/// a fish slapping about out of the water
pub const SH_FLOP: u8 = 22;
/// from here on, one a sound set of the materials (wasm/accra-phys/src/matter/table.rs SETS): a thing struck, dropped,
/// broken or dragged. Strength is how loud, in full (0 is silence); param its pitch, 10 more for the harder recordings
pub const SH_MATTER: u8 = 24;

/// what runs on (run.rs): which (0 none; 1 a reel wound, 2 its drag giving line, 3 the line off the spool), how fast against how it was recorded,
/// how loud (1: as a one-shot at its loudest would be), how far, from which side
pub const RUN_CAP: usize = 4;
pub const RUN_REC: usize = 5;
pub const R_WHAT: usize = 0;
pub const R_RATE: usize = 1;
pub const R_LEVEL: usize = 2;
pub const R_DIST: usize = 3;
pub const R_PAN: usize = 4;
