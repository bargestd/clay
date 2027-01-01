//! The regional jet's flight deck as a table: its faces, its controls, its screens. Laid out after the CRJ-705's own (docs/research/flying/reports/cockpit.md): one table, so that what is modelled, what moves and
//! what the pointer finds are the same thing. Places in the model's axes (m): x to its left, y aft of the nose, z up.
pub type P = [f32; 3];
pub fn add(a: P, b: P) -> P { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn mul(a: P, k: f32) -> P { a.map(|v| v * k) }
pub fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn cross(a: P, b: P) -> P { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
/// `p` turned about the line through `o` along the unit `k`
pub fn turn(p: P, o: P, k: P, a: f32) -> P { let (s, c) = a.sin_cos(); let q = add(p, mul(o, -1.0)); add(o, add(add(mul(q, c), mul(cross(k, q), s)), mul(k, dot(k, q) * (1.0 - c)))) }

/// a flat face with things on it: its middle, which way is right and up as one looks at it
#[derive(Clone, Copy)]
pub struct Face { pub o: P, pub r: P, pub u: P }
impl Face { pub fn n(&self) -> P { cross(self.r, self.u) } /** right, up, out of it (m) */ pub fn at(&self, u: f32, v: f32, out: f32) -> P { add(self.o, add(add(mul(self.r, u), mul(self.u, v)), mul(self.n(), out))) } }
const R: P = [-1.0, 0.0, 0.0];
/// the board: its foot, its top, how far it leans away
pub const BOARD: [f32; 4] = [1.862, 1.770, 2.62, 3.06];
pub fn board_y(z: f32) -> f32 { BOARD[0] + (BOARD[1] - BOARD[0]) * (z - BOARD[2]) / (BOARD[3] - BOARD[2]) }
const LEAN: P = [0.0, -0.204_6, 0.978_85];
pub mod on { pub const GLARE: usize = 0; pub const LEFT: usize = 1; pub const RIGHT: usize = 2; pub const BOARD: usize = 3; pub const FMS_L: usize = 4; pub const FMS_R: usize = 5; pub const LEVERS: usize = 6; pub const AFT: usize = 7; pub const OVER: usize = 8; pub const SIDE: usize = 9; }
pub const FACES: [Face; 10] = [
    Face { o: [0.0, 1.892, 3.095], r: R, u: [0.0, -0.1305, 0.99145] }, Face { o: [0.47, 1.892, 3.095], r: R, u: [0.0, -0.1305, 0.99145] }, Face { o: [-0.47, 1.892, 3.095], r: R, u: [0.0, -0.1305, 0.99145] },
    Face { o: [0.0, 1.8035, 2.90], r: R, u: LEAN },
    Face { o: [0.146, 2.0125, 2.7425], r: R, u: [0.0, -0.8905, 0.4550] }, Face { o: [-0.146, 2.0125, 2.7425], r: R, u: [0.0, -0.8905, 0.4550] },
    Face { o: [0.0, 2.300, 2.675], r: R, u: [0.0, -0.99831, 0.05808] }, Face { o: [0.0, 2.5375, 2.6591], r: R, u: [0.0, -0.99592, 0.09025] },
    Face { o: [0.0, 2.330, 3.640], r: R, u: [0.0, 0.94868, 0.31623] }, Face { o: [0.975, 2.34, 2.800], r: R, u: [0.0, -1.0, 0.0] },
];

/// the controls, by number: what the hands move (wasm/accra-flight hands.rs)
pub mod ctl {
    pub const YOKE: usize = 0; pub const PEDALS: usize = 1; pub const THRUST: usize = 2; pub const REVERSE: usize = 3; pub const SPOILERS: usize = 4; pub const FLAPS: usize = 5; pub const GEAR: usize = 6; pub const TILLER: usize = 7; pub const PARK: usize = 8; pub const TRIM: usize = 9;
    pub const PILOT: usize = 10; pub const SPEED: usize = 11; pub const HEADING: usize = 12; pub const APPROACH: usize = 13; pub const HEIGHT: usize = 14; pub const CLIMB: usize = 15;
    pub const SET_SPEED: usize = 16; pub const SET_HEADING: usize = 17; pub const SET_HEIGHT: usize = 18; pub const SET_CLIMB: usize = 19; pub const RANGE: usize = 20;
    pub const WARNING: usize = 21; pub const CAUTION: usize = 22; pub const HORN: usize = 23;
    pub const LAND_L: usize = 24; pub const LAND_N: usize = 25; pub const LAND_R: usize = 26; pub const TAXI: usize = 27; pub const SMOKING: usize = 28; pub const BELTS: usize = 29; pub const EMERGENCY: usize = 30;
    pub const DIM: usize = 31; pub const FLOOD: usize = 32; pub const DOME: usize = 33; pub const N: usize = 34;
}
#[derive(Clone, Copy, PartialEq)]
pub enum Kind { /** turned */ Knob, /** pressed, lit */ Key, /** thrown over */ Toggle }
/// a small control on a face: how big (m), what stands over it
pub struct Bit { pub ctl: usize, pub kind: Kind, pub on: usize, pub at: [f32; 2], pub r: f32, pub say: &'static str }
const fn b(ctl: usize, kind: Kind, on: usize, u: f32, v: f32, r: f32, say: &'static str) -> Bit { Bit { ctl, kind, on, at: [u, v], r, say } }
use Kind::*;
pub const BITS: [Bit; 31] = [
    // the flight control panel, in the middle under the glass
    b(ctl::PILOT, Key, on::GLARE, -0.165, 0.014, 0.0085, "AP ENG"), b(ctl::SPEED, Key, on::GLARE, -0.105, 0.014, 0.0085, "SPEED"), b(ctl::SET_SPEED, Knob, on::GLARE, -0.105, -0.018, 0.0095, ""), b(ctl::HEADING, Key, on::GLARE, -0.035, 0.014, 0.0085, "HDG"), b(ctl::SET_HEADING, Knob, on::GLARE, -0.035, -0.018, 0.0095, ""),
    b(ctl::APPROACH, Key, on::GLARE, 0.015, 0.014, 0.0085, "APPR"), b(ctl::HEIGHT, Key, on::GLARE, 0.070, 0.014, 0.0085, "ALT"), b(ctl::SET_HEIGHT, Knob, on::GLARE, 0.070, -0.018, 0.0095, ""), b(ctl::CLIMB, Key, on::GLARE, 0.120, 0.014, 0.0085, "VS"), b(ctl::SET_CLIMB, Knob, on::GLARE, 0.160, -0.004, 0.0120, "DOWN"),
    // the big lit keys before each pilot
    b(ctl::WARNING, Key, on::LEFT, 0.115, 0.010, 0.0135, "MASTER WARNING"), b(ctl::CAUTION, Key, on::LEFT, 0.080, 0.010, 0.0135, "MASTER CAUTION"), b(ctl::WARNING, Key, on::RIGHT, -0.115, 0.010, 0.0135, "MASTER WARNING"), b(ctl::CAUTION, Key, on::RIGHT, -0.080, 0.010, 0.0135, "MASTER CAUTION"),
    // by the wheels' lever
    b(ctl::HORN, Key, on::BOARD, -0.034, -0.120, 0.0085, "HORN"),
    b(ctl::RANGE, Knob, on::BOARD, -0.340, -0.116, 0.0095, "MAP RANGE"), b(ctl::DIM, Knob, on::BOARD, -0.500, -0.116, 0.0095, "SCREENS"), b(ctl::FLOOD, Knob, on::BOARD, -0.660, -0.116, 0.0095, "FLOOD"), b(ctl::RANGE, Knob, on::BOARD, 0.340, -0.116, 0.0095, "MAP RANGE"), b(ctl::DIM, Knob, on::BOARD, 0.500, -0.116, 0.0095, "SCREENS"),
    b(ctl::TRIM, Toggle, on::AFT, 0.034, -0.004, 0.0080, "STAB TRIM"),
    // overhead, along its front edge
    b(ctl::LAND_L, Toggle, on::OVER, -0.262, 0.050, 0.0075, "LEFT"), b(ctl::LAND_N, Toggle, on::OVER, -0.220, 0.050, 0.0075, "NOSE"), b(ctl::LAND_R, Toggle, on::OVER, -0.178, 0.050, 0.0075, "RIGHT"), b(ctl::TAXI, Toggle, on::OVER, -0.115, 0.050, 0.0075, "RECOG TAXI"), b(ctl::DOME, Toggle, on::OVER, -0.030, 0.050, 0.0075, "DOME"),
    b(ctl::SMOKING, Toggle, on::OVER, 0.100, 0.050, 0.0075, "NO SMKG"), b(ctl::BELTS, Toggle, on::OVER, 0.145, 0.050, 0.0075, "SEAT BELTS"), b(ctl::EMERGENCY, Toggle, on::OVER, 0.232, 0.050, 0.0075, "EMER LTS"),
    b(ctl::PARK, Knob, on::AFT, -0.030, -0.004, 0.0130, "PARK BRAKE"), b(ctl::FLOOD, Knob, on::BOARD, 0.660, -0.116, 0.0095, "FLOOD"),
];

/// the parts that move, by number (0: what stands still); the small controls follow, in the order of BITS
pub mod part { pub const COLUMN: usize = 1; /* and 2: the other pilot's */ pub const WHEEL: usize = 3; /* and 4 */ pub const PEDAL: usize = 5; /* left, right */ pub const THRUST: usize = 7; /* left, right */ pub const REVERSE: usize = 9; /* left, right */
    pub const SPOILERS: usize = 11; pub const FLAPS: usize = 12; pub const GEAR: usize = 13; pub const TILLER: usize = 14; pub const COMPASS: usize = 15; pub const BITS: usize = 16; }
pub const PARTS: usize = part::BITS + BITS.len();
/// a part: what it turns about or slides along, and the part it rides on
#[derive(Clone, Copy)]
pub struct Part { pub o: P, pub k: P, pub slides: bool, pub on: usize }
/// the pedestal ends here (aft): what is behind it between the seats is the way in to them (Kobina, 1 Jan 2027: "you put something in between the seats. how can someone walk and sit there")
pub const PEDESTAL: f32 = 2.600; /** half the way between the seats, their armrests up */ pub const WAY: f32 = 0.248;
pub const SEATS: [f32; 2] = [0.50, -0.50];
/// the yoke's middle; the levers' pivot and how long they are; the wheels' lever on the board; the tiller; the compass
pub const WHEEL: [f32; 2] = [2.085, 2.875]; pub const PIVOT: [f32; 2] = [2.300, 2.500]; pub const LEVER: f32 = 0.285; pub const SHORT: f32 = 0.235; pub const LEVERS: [f32; 4] = [0.030, -0.030, 0.135, -0.135];
pub const GEAR: P = [-0.030, 1.838, 2.752]; pub const GEAR_LONG: f32 = 0.074; pub const TILLER: P = [0.965, 2.270, 2.800]; pub const COMPASS: P = [0.0, 2.245, 3.575];
pub fn of(k: usize) -> Part {
    const X: P = [1.0, 0.0, 0.0]; let p = |o: P, k: P| Part { o, k, slides: false, on: 0 };
    match k {
        1 | 2 => p([SEATS[k - 1], 2.03, 2.34], X), 3 | 4 => Part { on: k - 2, ..p([SEATS[k - 3], WHEEL[0], WHEEL[1]], [0.0, 0.98894, 0.14834]) },
        5 | 6 => Part { o: [0.0; 3], k: [0.0, -1.0, 0.0], slides: true, on: 0 }, 7 | 8 => p([LEVERS[k - 7], PIVOT[0], PIVOT[1]], X),
        9 | 10 => Part { on: k - 2, ..p([LEVERS[k - 9], PIVOT[0] - 0.026, PIVOT[1] + LEVER - 0.030], X) }, 11 => p([LEVERS[2], PIVOT[0], PIVOT[1]], X), 12 => p([LEVERS[3], PIVOT[0], PIVOT[1]], X),
        13 => p(GEAR, X), 14 => p(TILLER, [0.0, 0.0, 1.0]), 15 => p(COMPASS, [0.0, 0.0, 1.0]),
        _ if k >= part::BITS && k < PARTS => { let q = &BITS[k - part::BITS]; let f = &FACES[q.on]; let o = f.at(q.at[0], q.at[1], 0.0); let n = f.n(); match q.kind { Knob => p(o, n), Key => Part { o, k: n, slides: true, on: 0 }, Toggle => p(o, f.r) } }
        _ => Part { o: [0.0; 3], k: X, slides: true, on: 0 },
    }
}
/// how far a toggle leans either way; how deep a key goes in
pub const THROW: f32 = 0.42; pub const PRESS: f32 = 0.0025;
pub const FLAP_STOPS: [f32; 6] = [0.40, 0.25, 0.09, -0.08, -0.24, -0.40];
pub fn flap_turn(stop: f32) -> f32 { let s = stop.clamp(0.0, 5.0); let i = (s as usize).min(4); FLAP_STOPS[i] + (FLAP_STOPS[i + 1] - FLAP_STOPS[i]) * (s - i as f32) }

/// what the pointer finds: a line with a thickness, riding on a part
pub struct Grip { pub ctl: usize, pub part: usize, pub a: P, pub b: P, pub r: f32 }
pub fn grips() -> Vec<Grip> {
    let mut g = Vec::new(); let mut put = |ctl: usize, part: usize, a: P, b: P, r: f32| g.push(Grip { ctl, part, a, b, r });
    for i in 0..2 { let x = SEATS[i]; for h in [-1.0f32, 1.0] { put(ctl::YOKE, 3 + i, [x + h * 0.150, 2.125, 2.985], [x + h * 0.155, 2.11, 2.875], 0.024); put(ctl::YOKE, 3 + i, [x, 2.085, 2.845], [x + h * 0.14, 2.095, 2.850], 0.026); put(ctl::PEDALS, 0, [x + h * 0.09, 1.62, 2.40], [x + h * 0.09, 1.60, 2.55], 0.06); }
        put(ctl::THRUST, 7 + i, [LEVERS[i], PIVOT[0], PIVOT[1] + 0.20], [LEVERS[i], PIVOT[0], PIVOT[1] + LEVER + 0.01], 0.022); put(ctl::REVERSE, 9 + i, [LEVERS[i], PIVOT[0] - 0.048, PIVOT[1] + LEVER - 0.030], [LEVERS[i], PIVOT[0] - 0.052, PIVOT[1] + LEVER + 0.022], 0.011); }
    put(ctl::SPOILERS, 11, [LEVERS[2], PIVOT[0], PIVOT[1] + 0.19], [LEVERS[2], PIVOT[0], PIVOT[1] + SHORT + 0.01], 0.020); put(ctl::FLAPS, 12, [LEVERS[3], PIVOT[0], PIVOT[1] + 0.19], [LEVERS[3], PIVOT[0], PIVOT[1] + SHORT + 0.01], 0.022);
    put(ctl::GEAR, 13, GEAR, [GEAR[0], GEAR[1] + GEAR_LONG, GEAR[2]], 0.020); put(ctl::TILLER, 14, [TILLER[0], TILLER[1] - 0.05, TILLER[2] + 0.045], [TILLER[0], TILLER[1] + 0.05, TILLER[2] + 0.045], 0.032);
    for (k, q) in BITS.iter().enumerate() { let f = &FACES[q.on]; put(q.ctl, part::BITS + k, f.at(q.at[0], q.at[1], 0.0), f.at(q.at[0], q.at[1], if q.kind == Key { 0.004 } else { 0.016 }), q.r * if q.kind == Toggle { 1.6 } else { 1.25 }); }
    g
}

/// the screens: where each is, and how big (m). `show`: which of the seven pictures it has (wasm/accra-flight screens.rs): both pilots' are the same
pub struct Screen { pub show: usize, pub on: usize, pub at: [f32; 2], pub half: [f32; 2] }
pub const TUBE: [f32; 2] = [0.0650, 0.0825];
pub const SCREENS: [Screen; 11] = [
    Screen { show: 0, on: on::BOARD, at: [-0.500, 0.004], half: TUBE }, Screen { show: 1, on: on::BOARD, at: [-0.335, 0.004], half: TUBE }, Screen { show: 2, on: on::BOARD, at: [-0.132, 0.012], half: TUBE }, Screen { show: 3, on: on::BOARD, at: [0.132, 0.012], half: TUBE },
    Screen { show: 1, on: on::BOARD, at: [0.335, 0.004], half: TUBE }, Screen { show: 0, on: on::BOARD, at: [0.500, 0.004], half: TUBE }, Screen { show: 4, on: on::BOARD, at: [0.0, 0.032], half: [0.0340, 0.0400] },
    Screen { show: 5, on: on::FMS_L, at: [0.0, 0.066], half: [0.0490, 0.0420] }, Screen { show: 5, on: on::FMS_R, at: [0.0, 0.066], half: [0.0490, 0.0420] }, Screen { show: 6, on: on::AFT, at: [-0.146, 0.026], half: [0.0460, 0.0260] }, Screen { show: 6, on: on::AFT, at: [0.146, 0.026], half: [0.0460, 0.0260] },
];
/// their places in the one picture they are all drawn into (left, top, width, height)
pub const SHOW: [f32; 2] = [1664.0, 880.0];
pub const SHOWN: [[f32; 4]; 7] = [[0.0, 0.0, 416.0, 528.0], [416.0, 0.0, 416.0, 528.0], [832.0, 0.0, 416.0, 528.0], [1248.0, 0.0, 416.0, 528.0], [0.0, 528.0, 299.0, 352.0], [299.0, 528.0, 410.0, 352.0], [709.0, 528.0, 416.0, 235.0]];

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn faces_are_square() { for f in FACES { assert!((dot(f.u, f.u) - 1.0).abs() < 2e-3 && dot(f.u, f.r).abs() < 1e-6); } assert!((board_y(2.90) - FACES[on::BOARD].o[1]).abs() < 1e-3, "{}", board_y(2.90)); for q in &BITS { assert!(q.ctl < ctl::N); } }
    /// nothing one can press lies on another on the same face
    #[test]
    fn apart() { for (i, a) in BITS.iter().enumerate() { for b in &BITS[i + 1..] { if a.on == b.on { let d = (a.at[0] - b.at[0]).hypot(a.at[1] - b.at[1]); assert!(d > a.r + b.r + 0.003, "{} and {}", a.say, b.say); } } } }
}
