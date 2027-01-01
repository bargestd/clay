//! The flight deck, after the CRJ-705's own (docs/research/flying/reports/cockpit.md): the board with its seven screens, the shield over it with the flight control panel and the big lit keys, the wheels' lever, the
//! pedestal (two flight computers, the levers, the radios), two yokes, pedals, the tiller, the panel overhead. Where each control is comes from wasm/accra-cockpit, which the hands read too.
//! What is printed is a mesh of its own (`Deck::ink`), laid over the rest; each corner says which part it moves with (the spare byte of its way). Boxes are boxes: two triangles a side.
use super::{cabin::*, surf::*, FLOOR};
use accra_cockpit::{self as ck, of, on, part, Face, Kind, BITS, FACES, SCREENS};
use accra_rooms::{finish as F, Mesh, P};

/// a live screen; a key that lights; what is lit from behind by a part's lamp
pub const SHOWN: u8 = 48; pub const KEY: u8 = 49;
const GREY: Paint = ([104, 112, 122], LINING); const DARK: Paint = ([50, 54, 60], F::SATIN); const BLACK: Paint = ([30, 32, 35], F::SATIN); const PIT: Paint = ([12, 13, 15], F::SATIN);
const FLEECE: Paint = ([168, 160, 146], F::CLOTH); const STEEL: Paint = ([172, 174, 176], F::ANODISED); const IVORY: Paint = ([206, 204, 192], F::SATIN); const PADDED: Paint = ([40, 43, 48], F::LEATHER);
/// the ink's colours (flightDeck.ts): on the panels; on a lit key; the compass's; on ivory
pub const WHITE: u8 = 0; pub const ONKEY: u8 = 1; pub const CARD: u8 = 2; pub const DARKER: u8 = 3;

#[derive(Default)]
pub struct Deck { pub m: Mesh, pub ink: Mesh, pub words: Vec<String> }
impl Deck {
    /// what `f` makes moves with part `k`
    fn part(&mut self, k: usize, f: impl FnOnce(&mut Deck)) { let (a, b) = (self.m.nrm.len(), self.ink.nrm.len()); f(self); for v in self.m.nrm[a..].chunks_exact_mut(4).chain(self.ink.nrm[b..].chunks_exact_mut(4)) { if v[3] == 0 { v[3] = k as i8; } } }
    /// a word on a face: its middle, how high its letters' line is (m); a cell is four times as wide as high
    fn say(&mut self, f: &Face, u: f32, v: f32, h: f32, ink: u8, t: &str, out: f32) {
        if t.is_empty() { return; } let k = self.words.iter().position(|w| w == t).unwrap_or_else(|| { self.words.push(t.into()); self.words.len() - 1 }); assert!(k < 416, "too many words");
        let (c, r) = ((k % 16) as u8 * 15, (k / 16) as u8 * 9); let n = f.n(); let w = h * 2.0;
        let q = [(-w, -0.5 * h, c, r + 9), (w, -0.5 * h, c + 15, r + 9), (w, 0.5 * h, c + 15, r), (-w, 0.5 * h, c, r)].map(|(x, y, a, b)| self.ink.vert(f.at(u + x, v + y, out), n, [a, b, ink], 47)); self.ink.idx.extend([q[0], q[1], q[2], q[0], q[2], q[3]]);
    }
    /// a box on a face: left, foot, right, top; from `lo` out of it to `hi`. Its back is left out
    fn block(&mut self, f: &Face, [u0, v0, u1, v1]: [f32; 4], lo: f32, hi: f32, p: Paint) {
        let m = &mut self.m; let q = |u, v, d| f.at(u, v, d); let neg = |a: P| ck::mul(a, -1.0);
        for (c, way) in [([q(u0, v0, hi), q(u1, v0, hi), q(u1, v1, hi), q(u0, v1, hi)], f.n()), ([q(u0, v0, lo), q(u1, v0, lo), q(u1, v0, hi), q(u0, v0, hi)], neg(f.u)), ([q(u0, v1, lo), q(u1, v1, lo), q(u1, v1, hi), q(u0, v1, hi)], f.u), ([q(u0, v0, lo), q(u0, v1, lo), q(u0, v1, hi), q(u0, v0, hi)], neg(f.r)), ([q(u1, v0, lo), q(u1, v1, lo), q(u1, v1, hi), q(u1, v0, hi)], f.r)] { if lo == hi && way != f.n() { continue; } flat(m, c, 9.0, Look::Way(way), p); }
    }
    fn plate(&mut self, f: &Face, [u0, v0, u1, v1]: [f32; 4], out: f32, p: Paint) { flat(&mut self.m, [f.at(u0, v0, out), f.at(u1, v0, out), f.at(u1, v1, out), f.at(u0, v1, out)], 0.12, Look::Way(f.n()), p); }
    /// a knob: eight sides, its edge taken off, a white line on it
    fn knob(&mut self, f: &Face, u: f32, v: f32, r: f32, high: f32, p: Paint) { turned(&mut self.m, f.at(u, v, 0.0), f.n(), &[(0.0, r), (high * 0.8, r * 0.90), (high, r * 0.72), (high, 0.0)], 10, p); self.block(f, [u - r * 0.10, v + r * 0.05, u + r * 0.10, v + r * 0.74], high, high + 0.0006, IVORY); }
    /// a lever's small bat, standing out of its face
    fn bat(&mut self, f: &Face, u: f32, v: f32, r: f32) { let (a, n) = (f.at(u, v, 0.0), f.n()); turned(&mut self.m, a, n, &[(0.0, r * 0.30), (r * 2.0, r * 0.42), (r * 2.3, r * 0.30), (r * 2.3, 0.0)], 6, STEEL); }
    fn screw(&mut self, f: &Face, u: f32, v: f32) { let q = [0.0f32, 1.2566, 2.5133, 3.7699, 5.0265].map(|a| f.at(u + 0.0030 * a.cos(), v + 0.0030 * a.sin(), 0.0008)); let n = f.n(); let i = q.map(|p| self.m.vert(p, n, [70, 74, 80], F::ANODISED)); for k in 1..4 { self.m.idx.extend([i[0], i[k], i[k + 1]]); } }
}
/// the board out to the walls: it comes nearer the crew to the sides
fn wing(x: f32) -> f32 { 1.45 * (x.abs() - 0.60).max(0.0).powf(1.5) }

pub fn deck() -> Deck {
    let mut d = Deck::default(); let up = Look::Way([0.0, 0.0, 1.0]);
    flat(&mut d.m, [[-1.14, 2.0, FLOOR], [1.14, 2.0, FLOOR], [1.20, FRONT - 0.04, FLOOR], [-1.20, FRONT - 0.04, FLOOR]], 0.3, up, ([62, 64, 68], RUG));
    flat(&mut d.m, [[-0.95, 1.42, FLOOR], [0.95, 1.42, FLOOR], [1.14, 2.0, FLOOR], [-1.14, 2.0, FLOOR]], 0.3, up, ([62, 64, 68], RUG));
    board(&mut d); shield(&mut d); pedestal(&mut d); levers(&mut d); overhead(&mut d);
    for (i, s) in [1.0f32, -1.0].into_iter().enumerate() { yoke(&mut d, i, s); seat(&mut d, s); side(&mut d, s); }
    bits(&mut d); screens(&mut d);
    d
}
fn board(d: &mut Deck) {
    let [y0, y1, z0, z1] = ck::BOARD; let at = |x: f32, t: f32| -> P { [x * (1.0 - 0.10 * t * ((x.abs() - 0.6).max(0.0) * 2.0)), y0 + (y1 - y0) * t + wing(x), z0 + (z1 - z0) * t] };
    let xs = [-1.02f32, -0.90, -0.78, -0.69, -0.60, -0.42, -0.245, 0.0, 0.245, 0.42, 0.60, 0.69, 0.78, 0.90, 1.02];
    sheet(&mut d.m, &[0.0f32, 0.5, 1.0].map(|t| xs.iter().map(|&x| at(x, t)).collect::<Vec<P>>()), Look::Way([0.0, 1.0, 0.1]), GREY);
    // the knees' room under it
    sheet(&mut d.m, &[steps(-1.02, 1.02, 0.17).iter().map(|&x| at(x, 0.0)).collect::<Vec<P>>(), steps(-0.97, 0.97, 0.17 * 0.95).iter().map(|&x| [x, 1.52, 2.57]).collect(), steps(-0.93, 0.93, 0.17 * 0.911).iter().map(|&x| [x, 1.44, FLOOR]).collect()], Look::Axis(0.0, 2.2), BLACK);
    let f = &FACES[on::BOARD];
    for u in [-0.585f32, -0.418, -0.25, -0.225, 0.225, 0.25, 0.418, 0.585] { for v in [-0.135f32, 0.125] { d.screw(f, u, v); } }
    for s in [-1.0f32, 1.0] { d.plate(f, [s * 0.2375 - 0.0007, -0.15, s * 0.2375 + 0.0007, 0.14], 0.0006, PIT); d.plate(f, [s * 0.4175 - 0.0007, -0.15, s * 0.4175 + 0.0007, 0.14], 0.0006, PIT); }
    // the wheels' lever: its plate, its gate, the lever with a wheel for a handle
    d.block(f, [-0.056, -0.184, 0.060, -0.094], 0.0, 0.006, DARK); let g = Face { o: f.at(0.0, 0.0, 0.006), ..*f }; d.plate(&g, [0.0235, -0.176, 0.0365, -0.112], 0.0005, PIT);
    d.say(&g, -0.002, -0.1025, 0.0068, WHITE, "LDG GEAR", 0.0006); d.say(&g, 0.0500, -0.120, 0.0062, WHITE, "UP", 0.0006); d.say(&g, 0.0500, -0.170, 0.0062, WHITE, "DN", 0.0006); d.say(&g, -0.030, -0.152, 0.0052, WHITE, "ANTI SKID", 0.0006); d.bat(&g, -0.030, -0.166, 0.0055);
    d.part(part::GEAR, |d| { let [x, y, z] = ck::GEAR; let l = ck::GEAR_LONG; boxed(&mut d.m, [x - 0.004, y - 0.03, z - 0.004], [x + 0.004, y + l, z + 0.004], 9.0, 0, STEEL); turned(&mut d.m, [x - 0.011, y + l, z], [1.0, 0.0, 0.0], &[(0.0, 0.0), (0.0, 0.015), (0.004, 0.019), (0.018, 0.019), (0.022, 0.015), (0.022, 0.0)], 14, IVORY); });
}
fn shield(d: &mut Deck) {
    // a padded brow over the board, back to the foot of the glass; its face holds the keys
    let rows: Vec<Vec<P>> = steps(-1.0, 1.0, 0.125).iter().map(|&x| { let e = wing(x) * 0.92; let n = 1.0 - 0.10 * (x.abs() - 0.6).max(0.0) * 2.0; let w = 1.0 - 0.14 * x * x;
        vec![[x * n, 1.785 + e, 3.048], [x * n * 0.99, 1.893 + e, 3.052], [x * n * 0.985, 1.883 + e, 3.128], [x * n * 0.97, 1.868 + e, 3.142], [x * n * 0.95, 1.83 + e, 3.149], [x * 0.84, 1.62 + e * 0.9, 3.140], [x * 0.68 * w, 1.40 + e * 0.9, 3.075]] }).collect();
    sheet(&mut d.m, &rows, Look::From([0.0, 1.72, 3.02]), PADDED);
    let f = FACES[on::GLARE]; d.block(&f, [-0.200, -0.0355, 0.200, 0.0350], -0.004, 0.006, DARK);
    for s in [on::LEFT, on::RIGHT] { let f = FACES[s]; d.block(&f, [-0.135, -0.0210, 0.135, 0.0320], -0.006, 0.004, BLACK); }
    // (what the real strip has by the two big ones: they come on with them)
    for (s, g) in [(on::LEFT, -1.0f32), (on::RIGHT, 1.0)] { let f = Face { o: FACES[s].at(0.0, 0.0, 0.004), ..FACES[s] }; for (k, t) in ["STALL", "GND PROX", "ENG FIRE", "APU FIRE", "PUSH"].iter().enumerate() { let u = g * (0.118 - 0.036 * k as f32); d.block(&f, [u - 0.0135, -0.0035, u + 0.0135, 0.0235], 0.0, 0.003, ([150, 40, 32], F::SATIN)); d.say(&f, u, 0.010, 0.0066, WHITE, t, 0.0034); } }
}
fn pedestal(d: &mut Deck) {
    let p = 0.226f32; let prof: [(f32, f32); 5] = [(1.840, 2.834), (1.900, 2.800), (2.125, 2.685), (2.475, 2.6648), (ck::PEDESTAL, 2.6535)];
    for s in [-1.0f32, 1.0] { for w in prof.windows(2) { let ((a, za), (b, zb)) = (w[0], w[1]); flat(&mut d.m, [[s * p, a, FLOOR], [s * p, b, FLOOR], [s * p, b, zb], [s * p, a, za]], 0.4, Look::Way([s, 0.0, 0.0]), GREY); } }
    for (k, w) in prof.windows(2).enumerate() { if k == 0 { continue; } let ((a, za), (b, zb)) = (w[0], w[1]);
        // (between the flight computers the top is lower: the wheels' lever is seen over it)
        flat(&mut d.m, [[-p, a, za], [p, a, za], [p, b, zb], [-p, b, zb]], 0.25, Look::Way([0.0, 0.1, 1.0]), GREY); }
    flat(&mut d.m, [[-p, ck::PEDESTAL, FLOOR], [p, ck::PEDESTAL, FLOOR], [p, ck::PEDESTAL, 2.6535], [-p, ck::PEDESTAL, 2.6535]], 0.4, Look::Way([0.0, 1.0, 0.0]), GREY);
    flat(&mut d.m, [[-p, 1.840, 2.834], [p, 1.840, 2.834], [p, 1.900, 2.800], [-p, 1.900, 2.800]], 0.25, Look::Way([0.0, 0.5, 1.0]), DARK);
    // the two flight computers: a screen, its keys, letters and figures
    for s in [on::FMS_L, on::FMS_R] { let f = FACES[s]; d.block(&f, [-0.073, -0.120, 0.073, 0.118], 0.0, 0.006, DARK); let f = Face { o: f.at(0.0, 0.0, 0.006), ..f };
        for g in [-1.0f32, 1.0] { for k in 0..5 { let v = 0.096 - 0.0145 * k as f32; d.block(&f, [g * 0.0625 - 0.0052, v - 0.0036, g * 0.0625 + 0.0052, v + 0.0036], 0.0, 0.003, IVORY); } }
        let mut key = |u: f32, v: f32, w: f32, t: &str| { d.block(&f, [u - w, v - 0.0042, u + w, v + 0.0042], 0.0, 0.0025, BLACK); d.say(&f, u, v, 0.0054, WHITE, t, 0.0028); };
        for (k, t) in ["FPLN", "LEGS", "DEP ARR", "PERF", "MSG", "EXEC"].iter().enumerate() { key(-0.055 + 0.022 * k as f32, 0.008, 0.0092, t); } for (k, t) in ["DIR", "TUNE", "PREV", "NEXT", "FIX", "CLR"].iter().enumerate() { key(-0.055 + 0.022 * k as f32, -0.004, 0.0092, t); }
        for (k, c) in "ABCDEFGHIJKLMNOPQRSTUVWXYZ./+-".chars().enumerate() { key(-0.009 + 0.0125 * (k % 6) as f32, -0.021 - 0.0185 * (k / 6) as f32 * 0.98, 0.0052, &c.to_string()); } for (k, c) in "1234567890. ".chars().enumerate() { if c != ' ' { key(-0.061 + 0.0135 * (k % 3) as f32, -0.021 - 0.0185 * (k / 3) as f32 * 0.98, 0.0052, &c.to_string()); } } }
    // the radios, the brake's handle and the trim between them; nothing behind: that is the way to the seats
    let a = FACES[on::AFT];
    for (n, g) in [-0.146f32, 0.146].into_iter().enumerate() { d.block(&a, [g - 0.073, -0.060, g + 0.073, 0.060], 0.0, 0.005, DARK); let f = Face { o: a.at(0.0, 0.0, 0.005), ..a }; for h in [-1.0f32, 1.0] { for k in 0..3 { let v = 0.044 - 0.018 * k as f32; d.block(&f, [g + h * 0.0625 - 0.0052, v - 0.0040, g + h * 0.0625 + 0.0052, v + 0.0040], 0.0, 0.003, IVORY); } }
        d.knob(&f, g - 0.048, -0.030, 0.0110, 0.016, BLACK); d.knob(&f, g + 0.048, -0.030, 0.0110, 0.016, BLACK); d.say(&f, g - 0.048, -0.0490, 0.0062, WHITE, "VOL", 0.0004); d.say(&f, g + 0.048, -0.0490, 0.0062, WHITE, "TUNE", 0.0004); d.say(&f, g, -0.030, 0.0070, WHITE, if n == 0 { "RADIO 1" } else { "RADIO 2" }, 0.0004); }
    d.block(&a, [-0.068, -0.060, 0.068, 0.060], 0.0, 0.0, DARK); d.say(&a, 0.034, 0.0230, 0.0062, WHITE, "STAB TRIM", 0.0005); d.say(&a, 0.034, 0.0135, 0.0054, WHITE, "NOSE DN", 0.0005); d.say(&a, 0.034, -0.0270, 0.0054, WHITE, "NOSE UP", 0.0005);
}
fn levers(d: &mut Deck) {
    let f = FACES[on::LEVERS]; d.block(&f, [-0.200, -0.168, 0.200, 0.166], 0.0, 0.004, DARK); let f = Face { o: f.at(0.0, 0.0, 0.004), ..f };
    for x in ck::LEVERS { let u = -x; let w = 0.0060; d.plate(&f, [u - w, -0.118, u + w, 0.118], 0.0004, PIT); }
    d.say(&f, 0.0, 0.1440, 0.0070, WHITE, "TO/GA", 0.0005); d.say(&f, 0.0, -0.1360, 0.0070, WHITE, "IDLE", 0.0005); d.say(&f, 0.0, 0.1290, 0.0066, WHITE, "THRUST", 0.0005);
    d.say(&f, -ck::LEVERS[2], 0.1420, 0.0068, WHITE, "SPOILERS", 0.0005); d.say(&f, -ck::LEVERS[2] - 0.030, 0.070, 0.0060, WHITE, "RETRACT", 0.0005); d.say(&f, -ck::LEVERS[2] - 0.030, -0.070, 0.0060, WHITE, "MAX", 0.0005);
    d.say(&f, -ck::LEVERS[3], 0.1420, 0.0068, WHITE, "FLAPS", 0.0005); for (k, t) in ["0", "1", "8", "20", "30", "45"].iter().enumerate() { let v = 0.175 * ck::FLAP_STOPS[k].tan(); for s in [-1.0f32, 1.0] { d.say(&f, -ck::LEVERS[3] + s * 0.022, v, 0.0080, WHITE, t, 0.0005); } }
    d.say(&f, -ck::LEVERS[2], -0.1290, 0.0058, WHITE, "REVERSER", 0.0005); for s in [-1.0f32, 1.0] { d.bat(&f, -ck::LEVERS[2] + s * 0.030, -0.148, 0.0060); }
    let [y, z] = ck::PIVOT;
    for i in 0..2 { let x = ck::LEVERS[i]; d.part(part::THRUST + i, |d| { boxed(&mut d.m, [x - 0.0045, y - 0.011, z + 0.02], [x + 0.0045, y + 0.011, z + ck::LEVER - 0.01], 9.0, 16, STEEL); let o = if i == 0 { -1.0 } else { 1.0 };
            // (the two handles meet in the middle: one hand takes both)
            soft(&mut d.m, Soft { c: [x + o * 0.006, y, z + ck::LEVER], h: [0.0235, 0.0165, 0.0190], e: [0.30, 0.30], tilt: 0.0, n: 12, k: 6 }, IVORY); let t = Face { o: [x + o * 0.006, y, z + ck::LEVER + 0.0190], r: [-1.0, 0.0, 0.0], u: [0.0, -1.0, 0.0] }; d.say(&t, 0.0, 0.0, 0.012, DARKER, if i == 0 { "1" } else { "2" }, 0.0006); });
        d.part(part::REVERSE + i, |d| { let (b, h) = (y - 0.026, z + ck::LEVER - 0.030); boxed(&mut d.m, [x - 0.0035, b - 0.022, h - 0.004], [x + 0.0035, b + 0.004, h + 0.004], 9.0, 0, STEEL); boxed(&mut d.m, [x - 0.0035, b - 0.027, h - 0.004], [x + 0.0035, b - 0.020, h + 0.046], 9.0, 0, STEEL); boxed(&mut d.m, [x - 0.014, b - 0.031, h + 0.040], [x + 0.014, b - 0.016, h + 0.054], 9.0, 0, BLACK); }); }
    for (k, x, p) in [(part::SPOILERS, ck::LEVERS[2], BLACK), (part::FLAPS, ck::LEVERS[3], IVORY)] { d.part(k, |d| { boxed(&mut d.m, [x - 0.0040, y - 0.010, z + 0.02], [x + 0.0040, y + 0.010, z + ck::SHORT], 9.0, 16, STEEL);
        if k == part::FLAPS { boxed(&mut d.m, [x - 0.021, y - 0.008, z + ck::SHORT - 0.012], [x + 0.021, y + 0.010, z + ck::SHORT + 0.016], 9.0, 0, p); boxed(&mut d.m, [x - 0.018, y + 0.010, z + ck::SHORT - 0.008], [x + 0.018, y + 0.022, z + ck::SHORT + 0.004], 9.0, 4, p); } else { soft(&mut d.m, Soft { c: [x, y, z + ck::SHORT + 0.002], h: [0.017, 0.013, 0.016], e: [0.35, 0.35], tilt: 0.0, n: 12, k: 6 }, p); } }); }
}
fn overhead(d: &mut Deck) {
    let f = FACES[on::OVER]; let (w, l) = (0.300f32, 0.800f32); d.block(&f, [-w, 0.0, w, l], -0.014, 0.0, GREY); d.block(&f, [-w - 0.004, -0.010, w + 0.004, 0.0], -0.012, 0.012, PADDED);
    d.say(&f, -0.220, 0.0870, 0.0076, WHITE, "LANDING LTS", 0.0005); d.say(&f, 0.122, 0.0870, 0.0076, WHITE, "PASS SIGNS", 0.0005); d.say(&f, 0.0, 0.0180, 0.0066, WHITE, "ON", 0.0005); d.plate(&f, [-w + 0.01, 0.0975, w - 0.01, 0.0985], 0.0005, IVORY);
    // the systems, each in its own box: a title, lit keys, bats and knobs
    let boxes: [([f32; 4], &str, [usize; 2], usize); 11] = [([-0.290, 0.110, -0.105, 0.270], "ELECTRICAL", [5, 3], 0), ([-0.095, 0.110, 0.095, 0.270], "FIRE PROTECTION", [4, 2], 1), ([0.105, 0.110, 0.290, 0.270], "BLEED AIR", [5, 3], 2), ([-0.290, 0.282, -0.105, 0.420], "FUEL", [4, 2], 2), ([-0.095, 0.282, 0.095, 0.420], "ENGINE START", [4, 2], 3), ([0.105, 0.282, 0.290, 0.420], "AIR COND", [4, 2], 1), ([-0.290, 0.432, -0.105, 0.580], "HYDRAULIC", [5, 2], 0), ([-0.095, 0.432, 0.095, 0.580], "APU", [3, 2], 3), ([0.105, 0.432, 0.290, 0.580], "ANTI ICE", [4, 2], 0), ([-0.290, 0.592, 0.0, 0.780], "CABIN PRESS", [7, 3], 1), ([0.010, 0.592, 0.290, 0.780], "CIRCUITS", [8, 4], 9)];
    for (r, t, [nu, nv], kind) in boxes { d.block(&f, r, 0.0, 0.003, DARK); let g = Face { o: f.at(0.0, 0.0, 0.003), ..f }; d.say(&g, (r[0] + r[2]) * 0.5, r[3] - 0.0095, 0.0084, WHITE, t, 0.0004);
        for j in 0..nv { for i in 0..nu { let (u, v) = (r[0] + (r[2] - r[0]) * (i as f32 + 0.5) / nu as f32, r[1] + (r[3] - r[1] - 0.020) * (j as f32 + 0.5) / nv as f32); match (i * 2 + j * 3 + kind) % 5 { _ if kind == 9 => turned(&mut d.m, g.at(u, v, 0.0), g.n(), &[(0.0, 0.0050), (0.010, 0.0046), (0.010, 0.0)], 6, BLACK), 0 | 3 => d.bat(&g, u, v, 0.0070), 1 => d.knob(&g, u, v, 0.0095, 0.013, BLACK), _ => d.block(&g, [u - 0.0100, v - 0.0085, u + 0.0100, v + 0.0085], 0.0, 0.0035, if kind == 1 && j == 1 { ([150, 40, 32], F::SATIN) } else { BLACK }) } } } }
    // the post between the panes, and the compass on it
    let [x, y, z] = ck::COMPASS; boxed(&mut d.m, [x - 0.012, y - 0.055, z + 0.026], [x + 0.012, y + 0.085, z + 0.044], 9.0, 0, BLACK); soft(&mut d.m, Soft { c: [x, y, z + 0.022], h: [0.034, 0.034, 0.012], e: [0.3, 0.9], tilt: 0.0, n: 16, k: 4 }, BLACK); soft(&mut d.m, Soft { c: [x, y, z - 0.026], h: [0.031, 0.031, 0.010], e: [0.3, 0.9], tilt: 0.0, n: 16, k: 4 }, BLACK);
    d.part(part::COMPASS, |d| { turned(&mut d.m, [x, y, z - 0.018], [0.0, 0.0, 1.0], &[(0.0, 0.0265), (0.034, 0.0265)], 24, PIT); for k in 0..12 { let a = k as f32 * std::f32::consts::TAU / 12.0; let (s, c) = a.sin_cos(); let n = [s, c, 0.0]; let f = Face { o: ck::add([x, y, z], ck::mul(n, 0.0272)), r: [-c, s, 0.0], u: [0.0, 0.0, 1.0] }; d.say(&f, 0.0, 0.004, 0.0105, CARD, ["N", "33", "30", "W", "24", "21", "S", "15", "12", "E", "6", "3"][(12 - k) % 12], 0.0004); d.plate(&f, [-0.0004, -0.014, 0.0004, -0.006], 0.0003, IVORY); } });
    d.part(0, |d| boxed(&mut d.m, [x - 0.0006, y + 0.0300, z - 0.017], [x + 0.0006, y + 0.0312, z + 0.014], 9.0, 0, ([220, 90, 30], F::SATIN)));
}
fn yoke(d: &mut Deck, i: usize, s: f32) {
    let x = s * 0.50; let [y, z] = ck::WHEEL;
    d.part(part::COLUMN + i, |d| { bar(&mut d.m, &[[x, 2.03, FLOOR], [x, 2.068, 2.79]], 0.030, 10, GREY); turned(&mut d.m, [x, 2.015, 2.865], [0.0, 1.0, 0.15], &[(0.0, 0.0), (0.0, 0.034), (0.048, 0.034), (0.048, 0.0)], 12, DARK); });
    d.part(part::WHEEL + i, |d| { let m = &mut d.m;
        soft(m, Soft { c: [x, y, z], h: [0.055, 0.022, 0.060], e: [0.25, 0.25], tilt: -0.15, n: 16, k: 6 }, BLACK);
        for h in [-1.0f32, 1.0] { bar(m, &[[x + h * 0.04, 2.085, 2.845], [x + h * 0.125, 2.09, 2.845], [x + h * 0.160, 2.11, 2.875], [x + h * 0.150, 2.13, 2.985]], 0.0150, 9, BLACK); soft(m, Soft { c: [x + h * 0.150, 2.132, 2.990], h: [0.020, 0.018, 0.026], e: [0.55, 0.55], tilt: 0.0, n: 10, k: 6 }, BLACK); }
        let f = Face { o: [x, y + 0.0235, z + 0.002], r: [-1.0, 0.0, 0.0], u: [0.0, -0.148, 0.989] }; d.plate(&f, [-0.041, -0.046, 0.041, 0.046], 0.0006, IVORY); for (k, t) in ["FLAPS 1  230", "FLAPS 20  220", "FLAPS 30  190", "FLAPS 45  175", "CRJ 900"].iter().enumerate() { d.say(&f, 0.0, 0.034 - 0.017 * k as f32, 0.0125, DARKER, t, 0.0010); } });
    for (k, h) in [1.0f32, -1.0].into_iter().enumerate() { let a = d.m.nrm.len(); d.part(part::PEDAL + k, |d| { boxed(&mut d.m, [x + h * 0.09 - 0.050, 1.604, FLOOR + 0.07], [x + h * 0.09 + 0.050, 1.626, FLOOR + 0.235], 9.0, 0, STEEL); for q in 0..4 { let z = FLOOR + 0.090 + 0.034 * q as f32; boxed(&mut d.m, [x + h * 0.09 - 0.044, 1.626, z], [x + h * 0.09 + 0.044, 1.630, z + 0.014], 9.0, 4, BLACK); } }); let _ = a; }
}
fn seat(d: &mut Deck, s: f32) {
    let x = s * 0.50; let m = &mut d.m; let e = [0.40, 0.30]; let lean = 0.16f32; let on = |u: f32, out: f32| -> P { [x, 2.86 + u * lean.sin() + out, 2.80 + u * lean.cos()] };
    soft(m, Soft { c: [x, 2.62, 2.755], h: [0.215, 0.225, 0.062], e, tilt: -0.05, n: 24, k: 10 }, FLEECE);
    soft(m, Soft { c: on(0.27, 0.0), h: [0.210, 0.055, 0.27], e, tilt: lean, n: 24, k: 10 }, FLEECE);
    soft(m, Soft { c: on(0.66, -0.005), h: [0.125, 0.045, 0.085], e, tilt: lean, n: 18, k: 8 }, ([52, 54, 60], F::LEATHER));
    soft(m, Soft { c: on(0.28, 0.062), h: [0.205, 0.022, 0.29], e: [0.2, 0.22], tilt: lean, n: 16, k: 8 }, ([96, 100, 106], F::SATIN));
    for h in [-1.0f32, 1.0] { if h == s { soft(m, Soft { c: [x + h * 0.245, 2.70, 2.99], h: [0.026, 0.17, 0.020], e: [0.5, 0.3], tilt: 0.0, n: 12, k: 6 }, BLACK); bar(m, &[[x + h * 0.245, 2.84, 2.98], [x + h * 0.235, 2.86, 2.76]], 0.013, 8, STEEL); } else { /* (the inner one folded up, out of the way in) */ soft(m, Soft { c: [x + h * 0.230, 2.925, 3.12], h: [0.020, 0.020, 0.16], e: [0.3, 0.5], tilt: 0.16, n: 12, k: 6 }, BLACK); } bar(m, &[[x + h * 0.07, 2.79, 3.34], [x + h * 0.085, 2.77, 2.90]], 0.012, 6, ([24, 26, 30], F::CLOTH)); }
    boxed(m, [x - 0.17, 2.46, FLOOR + 0.02], [x + 0.17, 2.80, 2.71], 0.3, 48, ([70, 74, 80], F::SATIN));
}
fn side(d: &mut Deck, s: f32) {
    for (c, y0, y1) in [(s * 1.07, 2.06, 2.60), (s * 1.19, 2.60, 3.30)] { let a = s * 0.86; boxed(&mut d.m, [a.min(c), y0, FLOOR], [a.max(c), y1, 2.80], 0.3, 16, GREY); }
    soft(&mut d.m, Soft { c: [s * 0.96, 2.49, 2.835], h: [0.055, 0.060, 0.012], e: [0.3, 0.3], tilt: 0.0, n: 10, k: 4 }, IVORY);
    if s > 0.0 { let [x, y, z] = ck::TILLER; turned(&mut d.m, [x, y, z], [0.0, 0.0, 1.0], &[(0.0, 0.050), (0.010, 0.046), (0.010, 0.0)], 16, DARK); let f = FACES[on::SIDE]; d.say(&f, 0.0, -0.005, 0.0110, WHITE, "N/W STEER", 0.0005);
        d.part(part::TILLER, |d| { turned(&mut d.m, [x, y, z + 0.008], [0.0, 0.0, 1.0], &[(0.0, 0.012), (0.030, 0.010)], 8, STEEL); boxed(&mut d.m, [x - 0.013, y - 0.055, z + 0.036], [x + 0.013, y + 0.055, z + 0.054], 9.0, 0, BLACK); }); }
}
/// the small controls of the table, each a part of its own
fn bits(d: &mut Deck) {
    for (k, q) in BITS.iter().enumerate() {
        let f = FACES[q.on]; let base = match q.on { on::GLARE => 0.006, on::LEFT | on::RIGHT => 0.004, _ => 0.0 }; let base = if q.ctl == ck::ctl::HORN { 0.006 } else { base }; let f = Face { o: f.at(0.0, 0.0, base), ..f }; let [u, v] = q.at;
        if q.on == on::BOARD && q.kind == Kind::Knob { d.block(&f, [u - 0.026, v - 0.019, u + 0.026, v + 0.023], 0.0, 0.003, DARK); }
        let f = if q.on == on::BOARD && q.kind == Kind::Knob { Face { o: f.at(0.0, 0.0, 0.003), ..f } } else { f };
        match q.kind {
            Kind::Key => { let big = q.r > 0.012; let h = if big { q.r } else { q.r * 0.72 }; let c = match q.ctl { ck::ctl::WARNING => [214, 34, 22], ck::ctl::CAUTION => [240, 150, 16], ck::ctl::HORN => [232, 226, 206], _ => [70, 226, 110] };
                d.part(part::BITS + k, |d| { d.block(&f, [u - q.r, v - h, u + q.r, v + h], 0.0, 0.0050, (c, KEY)); if big { let t: Vec<&str> = q.say.split(' ').collect(); d.say(&f, u, v + 0.0052, 0.0076, ONKEY, t[0], 0.0054); d.say(&f, u, v - 0.0052, 0.0076, ONKEY, t[1], 0.0054); } });
                if !big { d.say(&f, u, v + 0.0105, 0.0062, WHITE, q.say, 0.0005); } }
            Kind::Knob => { let high = q.r * 1.5; d.part(part::BITS + k, |d| if q.ctl == ck::ctl::SET_CLIMB { boxed_on(d, &f, [u - 0.006, v - 0.020, u + 0.006, v + 0.020], 0.008) } else if q.ctl == ck::ctl::PARK { turned(&mut d.m, f.at(u, v, 0.0), f.n(), &[(0.0, 0.005), (0.012, 0.005), (0.012, q.r), (0.022, q.r), (0.022, 0.0)], 12, ([196, 44, 30], F::SATIN)); } else { d.knob(&f, u, v, q.r, high, BLACK) });
                if q.ctl == ck::ctl::SET_CLIMB { d.say(&f, u + 0.020, v + 0.016, 0.0058, WHITE, "DOWN", 0.0005); d.say(&f, u + 0.020, v - 0.016, 0.0058, WHITE, "UP", 0.0005); } else if !q.say.is_empty() { d.say(&f, u, v + q.r + 0.0062, 0.0064, WHITE, q.say, 0.0005); } }
            Kind::Toggle => { turned(&mut d.m, f.at(u, v, 0.0), f.n(), &[(0.0, q.r * 0.9), (0.0025, q.r * 0.8), (0.0025, 0.0)], 8, STEEL); d.part(part::BITS + k, |d| d.bat(&f, u, v, q.r)); if q.ctl != ck::ctl::TRIM { d.say(&f, u, v - 0.0190, 0.0066, WHITE, q.say, 0.0005); } }
        }
    }
}
fn boxed_on(d: &mut Deck, f: &Face, r: [f32; 4], high: f32) { d.block(f, r, 0.0, high, BLACK); for k in 0..5 { let v = r[1] + (r[3] - r[1]) * (k as f32 + 0.5) / 5.0; d.block(f, [r[0], v - 0.0008, r[2], v + 0.0008], high, high + 0.0008, IVORY); } }
fn screens(d: &mut Deck) {
    for q in &SCREENS { let f = FACES[q.on]; let base = match q.on { on::FMS_L | on::FMS_R => 0.006, on::AFT => 0.005, _ => 0.0 }; let ([u, v], [w, h]) = (q.at, q.half); let b = if q.on == on::BOARD { 0.0105 } else { 0.004 }; let deep = if q.on == on::BOARD { 0.009 } else { 0.003 };
        // a frame standing out of the face, the glass a little back in it
        for r in [[u - w - b, v - h - b, u - w, v + h + b], [u + w, v - h - b, u + w + b, v + h + b], [u - w, v - h - b, u + w, v - h], [u - w, v + h, u + w, v + h + b]] { d.block(&f, r, base, base + deep, BLACK); }
        let n = f.n(); let o = base + deep * 0.45; let i = [(-w, -h, 0u8, 255u8), (w, -h, 255, 255), (w, h, 255, 0), (-w, h, 0, 0)].map(|(x, y, a, c)| d.m.vert(f.at(u + x, v + y, o), n, [a, c, q.show as u8], SHOWN)); d.m.idx.extend([i[0], i[1], i[2], i[0], i[2], i[3]]); }
    let _ = of(0);
}
