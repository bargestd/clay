//! The jet's numbers (docs/research/flying/reports/flying.md): where its surfaces, wheels and engines are, from the model itself, and what they give. Places are forward, left and up of
//! its middle of weight (m); the model's own are x to its left, y aft of its nose, z up from the ground. "Mine": no source gives it.
use crate::v3::V;
pub const MASS: f32 = 24_000.0;                         // light: 21.4 t empty, crew and some fuel
/// its middle of weight in the model (aft, up): between the wing's lift and the main wheels (mine)
pub const AFT: f32 = 18.60; pub const UP: f32 = 2.30;
/// how hard it is to roll, pitch and yaw (kg m2), by the usual shares of span and length for a jet with its engines at the tail
pub const TURN: V = V(215_000.0, 1_130_000.0, 1_250_000.0);
pub const WING: f32 = 71.1; pub const SPAN: f32 = 24.9;
pub const THRUST: f32 = 2.0 * 58_400.0;
/// for play, over the real thrust; the engines' time to answer (s; the real ones take several)
pub const BOOST: f32 = 1.30; pub const SPOOL: f32 = 1.5;
pub const REVERSE: f32 = 0.35;                          // mine
const fn at(left: f32, aft: f32, up: f32) -> V { V(AFT - aft, left, up - UP) }
pub const ENGINE: [V; 2] = [at(2.31, 25.64, 3.51), at(-2.31, 25.64, 3.51)];

/// one surface: where its force acts, its area, lift for an angle (1/rad), its angle when the nose is level (rad), when it stalls (rad)
pub struct Surface { pub at: V, pub up: V, pub area: f32, pub slope: f32, pub set: f32, pub stall: f32, pub wide: f32 }
const DI: f32 = 0.07;                                   // (the wing's rise and sweep, as one tilt)
const fn wing(s: f32, left: f32, aft: f32, area: f32, set: f32) -> Surface { Surface { at: at(s * left, aft, 1.75), up: V(0.0, -s * DI, 0.99755), area, slope: 4.9, set, stall: 0.245, wide: 8.7 } }
/// inner and outer wing left and right, tailplane left and right, fin, body
pub const SURFACES: [Surface; 8] = [
    wing(1.0, 3.2, 17.0, 22.5, 0.070), wing(-1.0, 3.2, 17.0, 22.5, 0.070), wing(1.0, 8.0, 19.05, 13.05, 0.045), wing(-1.0, 8.0, 19.05, 13.05, 0.045),
    Surface { at: at(2.0, 35.5, 6.3), up: V(0.0, 0.0, 1.0), area: 8.0, slope: 3.9, set: 0.0, stall: 0.30, wide: 4.6 }, Surface { at: at(-2.0, 35.5, 6.3), up: V(0.0, 0.0, 1.0), area: 8.0, slope: 3.9, set: 0.0, stall: 0.30, wide: 4.6 },
    Surface { at: at(0.0, 32.6, 5.2), up: V(0.0, 1.0, 0.0), area: 12.0, slope: 2.9, set: 0.0, stall: 0.35, wide: 1.6 }, Surface { at: at(0.0, 13.0, 2.9), up: V(0.0, 1.0, 0.0), area: 24.0, slope: 1.0, set: 0.0, stall: 0.5, wide: 0.6 },
];
/// full aileron, elevator and rudder: what each adds to its surface's lift number
pub const AILERON: f32 = 0.34; pub const ELEVATOR: f32 = 0.95; pub const RUDDER: f32 = 0.60; pub const TRIM: f32 = 0.55;
/// the flap lever's stops (degrees), what each adds to the wing's lift and drag numbers, and the most speed for it (m/s; the first from a source: 230 kt at 8, the others mine)
pub const FLAPS: [[f32; 4]; 6] = [[0.0, 0.0, 0.0, 200.0], [1.0, 0.10, 0.004, 118.0], [8.0, 0.28, 0.010, 118.0], [20.0, 0.55, 0.025, 113.0], [30.0, 0.78, 0.050, 98.0], [45.0, 1.00, 0.095, 90.0]];
pub const SLATS: f32 = 0.05;                            // rad later to stall with them out
pub const CLEAN: f32 = 0.021; pub const GEAR: f32 = 0.019; pub const SPOILERS: [f32; 2] = [0.065, 0.75]; // their drag, the share of lift they kill on the ground

/// a wheel: where it meets the ground, its spring (N/m) and damper
pub struct Wheel { pub at: V, pub spring: f32, pub damp: f32 }
pub const WHEELS: [Wheel; 3] = [Wheel { at: at(0.0, 2.55, -0.081), spring: 190_000.0, damp: 28_000.0 }, Wheel { at: at(2.115, 19.72, -0.0957), spring: 1_150_000.0, damp: 125_000.0 }, Wheel { at: at(-2.115, 19.72, -0.0957), spring: 1_150_000.0, damp: 125_000.0 }];
/// what scrapes when it comes down wrong: nose, belly, tail, wing tips, engines
pub const SKIN: [V; 7] = [at(0.0, 1.0, 1.9), at(0.0, 14.0, 1.20), at(0.0, 29.1, 1.60), at(12.2, 22.0, 2.0), at(-12.2, 22.0, 2.0), at(2.6, 26.0, 2.66), at(-2.6, 26.0, 2.66)];
/// how far it reaches, for what stands about: nose, wing tips, the wings' roots, the tailplane's tips
pub const REACH: [V; 7] = [at(0.0, 0.15, 2.2), at(12.3, 21.6, 2.0), at(-12.3, 21.6, 2.0), at(6.0, 17.0, 1.8), at(-6.0, 17.0, 1.8), at(4.4, 36.0, 6.2), at(-4.4, 36.0, 6.2)];
/// nose up on its wheels, the tail still a hand clear (rad)
pub const SCRAPE: f32 = 0.150;
