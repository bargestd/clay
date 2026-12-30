//! The driver's desk of the Pesa Link (docs/research/train, step 3), from three photographs of the class 632 and SA139 desks: a wrap-round desk of flat
//! facets under one hood, four screens, two double gauges, the levers, the buttons and the lamps. Every part that moves or lights is in `parts`: what
//! moves it (a control, or a value of the driving), about what line, how far. `state` gives each part's place and light from the driving's block; the
//! page only passes it to the shader. What a control does is the class 640 manual's (reports/cab.md); which button it is given to is ours.
//! A car's axes: x to its nose, y to its left, z up from the rails.
use crate::drive::{ctl, lamp, out, RANGE};
use crate::solid::{add, cross, dot, ears, mul, sub, unit, Solid, V3};

/// the desk's paints (src/rail/pesaDesk.ts, in this order)
pub mod id {
    pub const PLASTIC: u8 = 0; pub const PANEL: u8 = 1; pub const BEZEL: u8 = 2; pub const KEY: u8 = 3; pub const RIM: u8 = 4; pub const WHITE: u8 = 5; pub const RED: u8 = 6; pub const YELLOW: u8 = 7; pub const BLUE: u8 = 8;
    pub const GREEN: u8 = 9; pub const ORANGE: u8 = 10; pub const KNOB: u8 = 11; pub const POINTER: u8 = 12; pub const FACE: u8 = 13; pub const NEEDLE_R: u8 = 14; pub const NEEDLE_K: u8 = 15; pub const MUSHROOM: u8 = 16;
    pub const STEEL: u8 = 17; pub const RUBBER: u8 = 18; pub const CHEQUER: u8 = 19; pub const GRILLE: u8 = 20; pub const SCREEN: u8 = 21; /* to 24 */ pub const INK: u8 = 25; pub const INK_K: u8 = 26; pub const GLASS: u8 = 27; pub const VOID: u8 = 28;
}
use id::*;
pub const FLOOR: f32 = 1.64; const TOP: f32 = 2.36; const RISE: f32 = 0.25; const LEAN: f32 = 0.40;
/// the driver's eye in the car
pub const EYE: V3 = [18.95 + ON, 0.0, 2.97];
/// how far forward of the places written here it all stands (its deck then ends at the windscreen's foot as in the photographs)
const ON: f32 = 0.32;

/// the words beside the controls, in the order of their cells in the picture; the page writes them
pub const WORDS: [&str; 36] = ["POWER", "BRAKE", "TRAIN BRAKE", "RELEASE", "EMERGENCY", "FORWARD", "REVERSE", "SPEED HOLD", "DOORS LEFT", "CLOSE", "DOORS RIGHT", "HORN HIGH", "HORN LOW", "SAND", "SPEAK", "WASH", "LAMP TEST",
    "PARKING ON", "TRACK BRAKE", "DESK", "PARKING OFF", "ENGINES", "HEAD LAMPS", "STOP REQ.", "CAB LIGHT", "SALOON", "STOP ENG.", "DIMMER", "WIPER", "HEATING", "TRACTION", "FAULT", "DOORS SHUT", "VIGILANCE", "SLIP", "HOLDING"];
pub const WORDS2: [&str; 4] = ["DIRECTION", "HIGH BEAM", "PARKING", "bar"];
fn word(w: &str) -> u8 { (WORDS.iter().chain(&WORDS2).position(|x| *x == w).unwrap_or(0)) as u8 }
/// what each control is called where the page names it
pub const NAMES: [&str; ctl::N] = ["Power and brake lever", "Train brake valve", "Direction", "Speed hold", "Emergency brake", "Vigilance button", "Desk on", "Start engines", "Stop engines", "Parking brake on", "Parking brake off", "Track brake", "Sand", "Release left doors", "Close doors",
    "Release right doors", "Horn, high", "Horn, low", "Head lamps", "Cab light", "Saloon lights", "Instrument light", "Wiper", "Windscreen heating", "Lamp test", "Vigilance pedal", "Announcement", "Screen wash", "Sun blind"];

/// what moves a part and lights it
#[derive(Clone, Copy)]
pub struct Part { by: By, turn: bool, /** it is drawn out along its line from its pivot */ long: bool, pivot: V3, axis: V3, lo: f32, hi: f32, lamp: u32 }
#[derive(Clone, Copy)]
pub enum By { None, Ctl(u8), Out(u8, f32) }
/// a flat place: its middle or corner, right, up along it, out of it
#[derive(Clone, Copy)]
pub struct Fr { pub o: V3, pub u: V3, pub v: V3, pub n: V3 }
impl Fr {
    pub fn at(&self, u: f32, v: f32, n: f32) -> V3 { add(self.o, add(mul(self.u, u), add(mul(self.v, v), mul(self.n, n)))) }
    pub fn to(&self, u: f32, v: f32) -> Fr { Fr { o: self.at(u, v, 0.0), ..*self } }
    /** turned by `a` about its own out */ pub fn spun(&self, a: f32) -> Fr { let (s, c) = a.sin_cos(); Fr { u: add(mul(self.u, c), mul(self.v, s)), v: add(mul(self.v, c), mul(self.u, -s)), ..*self } }
}

pub struct Desk { pub s: Solid, /** ink and glass, drawn over it */ pub d: Solid, parts: Vec<Part>, grips: Vec<(u8, V3, f32)>, l: u32 }

/// a line of points bent through its corners, `n` pieces between each two
fn bend(q: &[[f32; 2]], n: usize) -> Vec<[f32; 2]> {
    let mut o = vec![];
    for k in 0..q.len() - 1 { let (a, b, c, d) = (q[k.saturating_sub(1)], q[k], q[k + 1], q[(k + 2).min(q.len() - 1)]);
        for j in 0..n { let t = j as f32 / n as f32; let f = |i: usize| 0.5 * (2.0 * b[i] + (c[i] - a[i]) * t + (2.0 * a[i] - 5.0 * b[i] + 4.0 * c[i] - d[i]) * t * t + (3.0 * b[i] - a[i] - 3.0 * c[i] + d[i]) * t * t * t); o.push([f(0), f(1)]); } }
    o.push(q[q.len() - 1]); o
}
/// a line walked in `n` even steps
fn even(q: &[[f32; 2]], n: usize) -> Vec<[f32; 2]> {
    let mut at = vec![0.0f32]; for w in q.windows(2) { at.push(at[at.len() - 1] + (w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1])); }
    let l = at[at.len() - 1]; let mut k = 0;
    (0..=n).map(|i| { let d = l * i as f32 / n as f32; while k + 2 < at.len() && at[k + 1] < d { k += 1; } let t = ((d - at[k]) / (at[k + 1] - at[k]).max(1e-6)).clamp(0.0, 1.0); [q[k][0] + (q[k + 1][0] - q[k][0]) * t, q[k][1] + (q[k + 1][1] - q[k][1]) * t] }).collect()
}
/// plan places are (to the right, forward)
fn w3(p: [f32; 2], z: f32) -> V3 { [p[1], -p[0], z] }

impl Desk {
    pub fn part(&mut self, by: By, turn: bool, pivot: V3, axis: V3, lo: f32, hi: f32, lamp: u32) -> u8 { self.parts.push(Part { by, turn, long: false, pivot, axis, lo, hi, lamp }); self.parts.len() as u8 }
    pub fn stretch(&mut self) { if let Some(p) = self.parts.last_mut() { p.long = true; } }
    pub fn on(&mut self, p: u8) { self.s.part = p; self.d.part = p; }
    fn near(&self) -> bool { self.l == 0 }
    /** rows of points shaded smooth, out by the right hand of along-a-row then along-the-rows */
    fn sheet(&mut self, rows: &[Vec<V3>], id: u8) {
        let (n, m) = (rows.len(), rows[0].len()); let b = self.s.count();
        for i in 0..n { for j in 0..m { let a = sub(rows[i][(j + 1).min(m - 1)], rows[i][j.max(1) - 1]); let c = sub(rows[(i + 1).min(n - 1)][j], rows[i.max(1) - 1][j]); self.s.v(rows[i][j], unit(cross(a, c)), id, [0, 0]); } }
        for i in 0..n as u32 - 1 { for j in 0..m as u32 - 1 { let q = b + i * m as u32 + j; self.s.tri(q, q + 1, q + m as u32 + 1); self.s.tri(q, q + m as u32 + 1, q + m as u32); } }
    }
    /** a flat shape in plan (counter-clockwise), facing up or down */
    fn flat(&mut self, q: &[[f32; 2]], z: f32, up: bool, id: u8) {
        let b = self.s.count(); for p in q { self.s.v(w3(*p, z), [0.0, 0.0, if up { 1.0 } else { -1.0 }], id, [0, 0]); }
        for t in ears(q).chunks(3) { if up { self.s.tri(b + t[0], b + t[1], b + t[2]) } else { self.s.tri(b + t[0], b + t[2], b + t[1]) } }
    }
    /** a wall standing on a line in plan, facing to its right as it goes */
    fn wall(&mut self, q: &[[f32; 2]], z0: f32, z1: f32, id: u8) { for w in q.windows(2) { self.s.face(&[w3(w[0], z0), w3(w[1], z0), w3(w[1], z1), w3(w[0], z1)], id); } }
    pub fn quad(&mut self, f: &Fr, r: [f32; 4], n: f32, id: u8, c: [u8; 4], over: bool) { let q = [f.at(r[0], r[1], n), f.at(r[2], r[1], n), f.at(r[2], r[3], n), f.at(r[0], r[3], n)]; if over { self.d.picture(q, id, c) } else { self.s.picture(q, id, c) } }
    pub fn block(&mut self, f: &Fr, lo: V3, hi: V3, r: f32, id: u8) { self.s.cuboid_at(f.u, f.v, f.n, f.o, lo, hi, r, id); }
    /** words beside a control: `h` their cell's height */
    fn say(&mut self, f: &Fr, u: f32, v: f32, w: &str, h: f32) { if !self.near() { return; } let k = word(w); let (x, y) = (k % 8 * 32, k / 8 * 8); let keep = self.d.part; self.d.part = 0; self.quad(f, [u - 2.0 * h, v - h * 0.5, u + 2.0 * h, v + h * 0.5], 0.0006, INK, [x, y, x + 31, y + 8], true); self.d.part = keep; }
    pub fn sign(&mut self, f: &Fr, k: u8, r: f32, n: f32, id: u8) { if !self.near() { return; } let (x, y) = (k % 16 * 16, 96 + k / 16 * 16); self.quad(f, [-r, -r, r, r], n, id, [x, y, x.saturating_add(16), y + 16], true); }
    pub fn grip(&mut self, c: usize, p: V3, r: f32) { self.grips.push((c as u8, p, r)); }
    /** a round button or lamp in its ring */
    #[allow(clippy::too_many_arguments)]
    fn button(&mut self, f: &Fr, u: f32, v: f32, r: f32, cap: u8, c: Option<usize>, lamp: u32, sign: u8, name: &str) {
        let f = f.to(u, v);
        if self.near() { self.s.lathe(f.o, f.n, &[[0.0, r + 0.0045], [0.0035, r + 0.0035], [0.0042, r + 0.0018], [0.0042, r + 0.0004], [0.0, r + 0.0004]], RIM); }
        let p = self.part(c.map_or(By::None, |c| By::Ctl(c as u8)), false, [0.0; 3], f.n, 0.0, if c.is_some() { -0.0032 } else { 0.0 }, lamp); self.on(p);
        let h = if c.is_some() { 0.0062 } else { 0.0050 };
        if self.near() { self.s.lathe(f.o, f.n, &[[0.0, r], [h - 0.0012, r], [h - 0.0003, r - 0.0008], [h, r - 0.002], [h, 0.0]], cap); } else { self.s.lathe(f.o, f.n, &[[0.0, r], [h, r], [h, 0.0]], cap); }
        if sign < 64 { self.sign(&f, sign, r * 0.70, h + 0.0003, if cap == WHITE || cap == YELLOW || cap == ORANGE { INK_K } else { INK }); }
        self.on(0);
        if let Some(c) = c { self.grip(c, f.at(0.0, 0.0, h), r + 0.004); }
        if !name.is_empty() { self.say(&f, 0.0, -r - 0.0105, name, 0.0092); }
    }
    /** a turned switch with a pointer: `lo` and `hi` its ends (rad, from upright, plus: to the left) */
    fn knob(&mut self, f: &Fr, u: f32, v: f32, r: f32, c: usize, lo: f32, hi: f32, name: &str) {
        let f = f.to(u, v);
        if self.near() { self.s.lathe(f.o, f.n, &[[0.0, r + 0.005], [0.003, r + 0.004], [0.004, r + 0.002], [0.004, 0.0]], RIM); }
        let p = self.part(By::Ctl(c as u8), true, f.o, f.n, lo, hi, 0); self.on(p);
        self.s.lathe(f.o, f.n, &[[0.0, r], [0.010, r * 0.95], [0.012, r * 0.88], [0.012, 0.0]], KNOB);
        self.block(&f, [-r * 0.32, -r * 0.98, 0.010], [r * 0.32, r * 1.12, 0.026], 0.0025, KNOB);
        self.block(&f, [-0.0011, r * 0.1, 0.0258], [0.0011, r * 1.06, 0.0264], 0.0, POINTER);
        self.on(0); self.grip(c, f.at(0.0, 0.0, 0.013), r + 0.007);
        self.say(&f, 0.0, -r - 0.0145, name, 0.0092);
        if self.near() { for k in 0..3 { let a = lo + (hi - lo) * k as f32 * 0.5; let g = f.spun(a); self.quad(&g, [-0.0007, r + 0.0065, 0.0007, r + 0.0105], 0.0005, INK, [4, 188, 5, 189], true); } }
    }
    /** a double gauge under glass; its needles' values are 0 to 12 bar round three quarters */
    fn gauge(&mut self, f: &Fr, u: f32, v: f32, r: f32, dial: u8, a: usize, b: usize) {
        let f = f.to(u, v); let hi = 0.75 * std::f32::consts::PI;
        self.s.lathe(f.o, f.n, &[[0.0, r + 0.010], [0.010, r + 0.009], [0.014, r + 0.005], [0.014, r + 0.001], [0.004, r]], BEZEL); self.s.lathe(f.o, f.n, &[[0.004, r + 0.001], [0.004, 0.0]], FACE);
        if self.near() { let x = dial * 64; self.quad(&f, [-r, -r, r, r], 0.0044, INK_K, [x, 192, x + 64, 255], true); }
        for (k, (o, id, l)) in [(a, NEEDLE_R, 0.78), (b, NEEDLE_K, 0.66)].into_iter().enumerate() { let z = 0.006 + k as f32 * 0.0022; let p = self.part(By::Out(o as u8, 1.0 / 12.0), true, f.o, f.n, hi, -hi, 0); self.on(p); self.block(&f, [-0.0012, -r * 0.2, z], [0.0012, r * l, z + 0.0009], 0.0, id); self.on(0); }
        self.s.lathe(f.at(0.0, 0.0, 0.006), f.n, &[[0.0, 0.006], [0.004, 0.0055], [0.0045, 0.0]], KNOB);
        let n = if self.near() { 28 } else { 10 }; let c = self.d.v(f.at(0.0, 0.0, 0.0135), f.n, GLASS, [0, 0]); for k in 0..n { let (y, x) = (std::f32::consts::TAU * k as f32 / n as f32).sin_cos(); self.d.v(f.at((r + 0.002) * x, (r + 0.002) * y, 0.0135), f.n, GLASS, [0, 0]); } for k in 0..n { self.d.tri(c, c + 1 + k, c + 1 + (k + 1) % n); }
    }
    /** a screen in its frame with the soft keys round it; `n` which picture */
    fn screen(&mut self, f: &Fr, u: f32, v: f32, w: f32, h: f32, n: u8, keys: [usize; 2]) {
        let f = f.to(u, v); let (ew, eh) = (w * 0.5 + if keys[1] > 0 { 0.026 } else { 0.014 }, h * 0.5 + if keys[0] > 0 { 0.022 } else { 0.012 });
        self.block(&f, [-ew, -eh, -0.01], [ew, eh, 0.009], 0.003, BEZEL);
        self.block(&f, [-w * 0.5 - 0.003, -h * 0.5 - 0.003, 0.009], [w * 0.5 + 0.003, h * 0.5 + 0.003, 0.0095], 0.0, VOID);
        self.quad(&f, [-w * 0.5, -h * 0.5, w * 0.5, h * 0.5], 0.0098, SCREEN + n, [0, 0, 255, 255], false);
        self.quad(&f, [-w * 0.5, -h * 0.5, w * 0.5, h * 0.5], 0.0112, GLASS, [0, 0, 255, 255], true);
        if !self.near() { return; }
        for k in 0..keys[0] { let x = (k as f32 + 0.5) / keys[0] as f32 * w - w * 0.5; for y in [h * 0.5 + 0.0115, -h * 0.5 - 0.0115] { self.key(&f.to(x, y), 0.0062, 0.009, k as u8 % 10); } }
        for k in 0..keys[1] { let y = (k as f32 + 0.5) / keys[1] as f32 * h - h * 0.5; for x in [w * 0.5 + 0.0145, -w * 0.5 - 0.0145] { self.key(&f.to(x, y), 0.0062, 0.009, 10 + (k as u8 + if x > 0.0 { 3 } else { 0 }) % 6); } }
    }
    fn key(&mut self, f: &Fr, r: f32, n: f32, sign: u8) { self.block(f, [-r, -r, n - 0.001], [r, r, n + 0.0022], 0.0012, KEY); let k = 32 + sign; let (x, y) = (k % 16 * 16, 96 + k / 16 * 16); self.quad(f, [-r * 0.7, -r * 0.7, r * 0.7, r * 0.7], n + 0.0025, INK, [x, y, x.saturating_add(16), y + 16], true); }
    /** a lever in its slot: how tall, its ends' lean (rad, plus: back to the driver), its handle */
    #[allow(clippy::too_many_arguments)]
    fn lever(&mut self, f: &Fr, u: f32, v: f32, h: f32, c: usize, lo: f32, hi: f32, tee: u8) {
        let f = f.to(u, v); let r = if tee == 2 { 0.024 } else { 0.036 };
        // the plate, the drum that turns under it with its slot
        self.block(&f, [-r * 0.85, -r * 1.9, 0.0], [r * 0.85, r * 1.9, 0.004], 0.0015, BEZEL);
        let piv = f.at(0.0, 0.0, -r * 0.35);
        let p = self.part(By::Ctl(c as u8), true, piv, f.u, lo, hi, if tee == 0 { lamp::VIGIL } else { 0 }); self.on(p);
        self.s.lathe(add(piv, mul(f.u, -r * 0.55)), f.u, &[[0.0, r * 0.4], [0.0, r * 1.25], [0.003, r * 1.32], [r * 1.1 - 0.003, r * 1.32], [r * 1.1, r * 1.25], [r * 1.1, r * 0.4]], KNOB);
        let top = f.at(0.0, 0.0, h);
        self.s.lathe(f.at(0.0, 0.0, r * 0.7), f.n, &[[0.0, 0.0085], [0.012, 0.0085], [0.014, 0.006], [h - r * 0.7, 0.0055]], STEEL);
        match tee {
            // a grip across, with the vigilance button in its end
            0 => { let a = add(top, mul(f.u, -0.047)); self.s.lathe(a, f.u, &[[0.0, 0.0], [0.001, 0.011], [0.008, 0.0165], [0.030, 0.0175], [0.047, 0.0160], [0.064, 0.0175], [0.086, 0.0165], [0.093, 0.011], [0.094, 0.0]], KNOB); self.s.lathe(f.at(0.0, 0.0, h - 0.032), f.n, &[[0.0, 0.0075], [0.006, 0.011], [0.022, 0.012]], RUBBER);
                self.s.lathe(f.at(0.0, 0.0, h + 0.0130), f.n, &[[0.0, 0.0085], [0.0045, 0.0085], [0.0055, 0.0075], [0.0055, 0.0]], YELLOW); }
            1 => { self.s.lathe(f.at(0.0, 0.0, h - 0.016), f.n, &[[-0.03, 0.007], [-0.026, 0.0105], [0.0, 0.012], [0.0016, 0.0155], [0.008, 0.0212], [0.016, 0.0232], [0.026, 0.0212], [0.034, 0.0145], [0.038, 0.006], [0.0385, 0.0]], KNOB); }
            _ => { self.s.lathe(f.at(0.0, 0.0, h - 0.026), f.n, &[[0.0, 0.006], [0.004, 0.0105], [0.020, 0.0125], [0.032, 0.0115], [0.037, 0.007], [0.038, 0.0]], KNOB); }
        }
        self.on(0);
        for t in [0.0, 0.5, 1.0] { let a = lo + (hi - lo) * t; let (s, co) = a.sin_cos(); self.grip(c, f.at(0.0, -s * h, co * h - r * 0.35), if tee == 0 { 0.045 } else { 0.03 }); }
    }

    /// the whole desk: `l` 0 near, 1 plain (seen through the windscreen)
    pub fn new(l: u32) -> Desk { Desk::make(l, true) }
    /// `cab`: with the cab round it, to be drawn; without, only what moves and what can be taken hold of is wanted
    pub fn make(l: u32, cab: bool) -> Desk {
        let mut k = Desk { s: Solid::new(if l == 0 { 26 } else { 8 }), d: Solid::new(12), parts: vec![], grips: vec![], l };
        let near = l == 0; let step = if near { 8 } else { 2 };
        // ------ in plan, (to the right, forward): the foot of the instrument panels from the left wall to the right, and the worktop's front edge
        let base = [[-1.36f32, 19.27], [-1.02, 19.27], [-0.74, 19.62], [-0.29, 19.80], [0.18, 19.82], [0.63, 19.62], [0.93, 19.22], [1.36, 19.20]];
        let front = bend(&[[-1.02, 19.03], [-0.74, 19.17], [-0.42, 19.36], [0.0, 19.42], [0.28, 19.36], [0.50, 19.13], [0.72, 18.97], [0.93, 18.95]], step);
        // the panels' tops: the same line set back by their lean, its corners mitred, so each panel is flat and meets the next
        let back = RISE * LEAN.tan();
        let top: Vec<[f32; 2]> = (0..base.len()).map(|i| { let nrm = |a: [f32; 2], b: [f32; 2]| { let (x, y) = (b[0] - a[0], b[1] - a[1]); let l = x.hypot(y); [-y / l, x / l] };
            let a = nrm(base[i.max(1) - 1], base[i.max(1)]); let b = nrm(base[i.min(base.len() - 2)], base[i.min(base.len() - 2) + 1]); let m = [a[0] + b[0], a[1] + b[1]]; let q = back * 2.0 / (m[0] * m[0] + m[1] * m[1]).max(0.5); let q = q.min(back * 1.2); [base[i][0] + m[0] * q, base[i][1] + m[1] * q] }).collect();
        for i in 0..base.len() - 1 { k.s.face(&[w3(base[i], TOP), w3(base[i + 1], TOP), w3(top[i + 1], TOP + RISE), w3(top[i], TOP + RISE)], if i == 0 || i == 6 { PLASTIC } else { PANEL }); }
        let fr = |i: usize| { let (a, b) = (w3(base[i], TOP), w3(base[i + 1], TOP)); let u = unit(sub(b, a)); let out = cross(u, [0.0, 0.0, 1.0]); let v = unit(add([0.0, 0.0, LEAN.cos()], mul(out, -LEAN.sin()))); Fr { o: a, u, v, n: cross(u, v) } };
        let wide = |i: usize| (base[i + 1][0] - base[i][0]).hypot(base[i + 1][1] - base[i][1]);
        // ------ the worktop, its rounded edge, the apron under it
        let mut q = front.clone(); q.extend(base[1..7].iter().rev()); k.flat(&q, TOP, true, PLASTIC);
        { let n = front.len(); let nrm: Vec<[f32; 2]> = (0..n).map(|i| { let (a, b) = (front[i.max(1) - 1], front[(i + 1).min(n - 1)]); let (x, y) = (b[0] - a[0], b[1] - a[1]); let l = x.hypot(y); [y / l, -x / l] }).collect();
            let prof: &[[f32; 2]] = if near { &[[0.0, 0.0], [0.009, -0.002], [0.016, -0.008], [0.019, -0.018], [0.018, -0.085], [0.012, -0.098], [-0.01, -0.104], [-0.10, -0.112]] } else { &[[0.0, 0.0], [0.018, -0.012], [0.016, -0.095], [-0.10, -0.112]] };
            let rows: Vec<Vec<V3>> = prof.iter().rev().map(|p| (0..n).map(|i| w3([front[i][0] + nrm[i][0] * p[0], front[i][1] + nrm[i][1] * p[0]], TOP + p[1])).collect()).collect(); k.sheet(&rows, PLASTIC);
            k.flat(&q, TOP - 0.111, false, VOID); let e = [front[0], front[n - 1]]; k.s.face(&[w3(base[1], TOP - 0.11), w3(e[0], TOP - 0.11), w3(e[0], TOP), w3(base[1], TOP)], PLASTIC); k.s.face(&[w3(e[1], TOP - 0.11), w3(base[6], TOP - 0.11), w3(base[6], TOP), w3(e[1], TOP)], PLASTIC); }
        // ------ the hood: a lip over the panels, then the deck forward to the windscreen's foot
        { let n = if near { 72 } else { 24 }; let mut a = even(&top, n); for _ in 0..if near { 10 } else { 2 } { let c = a.clone(); for i in 1..n { for j in 0..2 { a[i][j] = 0.25 * c[i - 1][j] + 0.5 * c[i][j] + 0.25 * c[i + 1][j]; } } }
            let far = even(&bend(&[[-1.36f32, 19.95], [-1.33, 20.2], [-1.18, 20.44], [-0.8, 20.58], [0.0, 20.64], [0.8, 20.58], [1.18, 20.44], [1.33, 20.2], [1.36, 19.95]].map(|p| [p[0], p[1] - ON]), 6), n);
            let nrm: Vec<[f32; 2]> = (0..=n).map(|i| { let (p, q) = (a[i.max(1) - 1], a[(i + 1).min(n)]); let (x, y) = (q[0] - p[0], q[1] - p[1]); let l = x.hypot(y); [y / l, -x / l] }).collect();
            let z = TOP + RISE; let lip = |out: f32, dz: f32| -> Vec<V3> { (0..=n).map(|i| w3([a[i][0] + nrm[i][0] * out, a[i][1] + nrm[i][1] * out], z + dz)).collect() };
            let over = |t: f32, dz: f32| -> Vec<V3> { (0..=n).map(|i| w3([a[i][0] + (far[i][0] - a[i][0]) * t, a[i][1] + (far[i][1] - a[i][1]) * t], z + dz)).collect() };
            let rows = if near { vec![lip(-0.02, -0.004), lip(0.040, -0.004), lip(0.050, -0.001), lip(0.056, 0.007), lip(0.056, 0.016), lip(0.050, 0.025), lip(0.036, 0.032), lip(0.0, 0.040), over(0.12, 0.045), over(0.45, 0.047), over(0.85, 0.035), over(1.0, 0.0), over(1.0, -0.12)] } else { vec![lip(-0.02, -0.004), lip(0.052, 0.0), lip(0.045, 0.028), over(0.1, 0.044), over(1.0, 0.0), over(1.0, -0.12)] };
            k.sheet(&rows, PLASTIC); }
        // ------ the cabinets either side of the footwell, its floor of chequer plate, the foot rest and the vigilance pedal
        let left = [[-0.44f32, 19.95], [-1.36, 19.95], [-1.36, 19.22], [-1.02, 19.20], [-0.74, 19.30], [-0.44, 19.46]]; let right = [[0.40f32, 19.34], [0.56, 19.20], [0.76, 19.08], [0.95, 19.06], [1.36, 19.06], [1.36, 19.95], [0.40, 19.95]];
        k.wall(&[left[2], left[3], left[4], left[5], left[0]], FLOOR, TOP - 0.10, PLASTIC); k.wall(&[right[6], right[0], right[1], right[2], right[3], right[4]], FLOOR, TOP - 0.10, PLASTIC);
        k.flat(&[[-1.36, 19.22], [-1.02, 19.20], [-1.02, 19.30], [-1.36, 19.30]], TOP - 0.10, true, PLASTIC); k.wall(&[[-1.36, 19.265], [-1.02, 19.265]], TOP - 0.10, TOP, PLASTIC);
        k.flat(&[[0.93, 19.06], [1.36, 19.06], [1.36, 19.30], [0.93, 19.30]], TOP - 0.10, true, PLASTIC); k.wall(&[[0.93, 19.215], [1.36, 19.195]], TOP - 0.10, TOP, PLASTIC);
        let tread = |k: &mut Desk, a: V3, b: V3, c: V3, d: V3| { let (w, h) = (dot(sub(b, a), sub(b, a)).sqrt(), dot(sub(d, a), sub(d, a)).sqrt()); k.s.picture([a, b, c, d], CHEQUER, [0, 0, (w * 200.0) as u8, (h * 200.0) as u8]); };
        tread(&mut k, w3([-0.44, 19.08], FLOOR + 0.004), w3([0.40, 19.08], FLOOR + 0.004), w3([0.40, 19.66], FLOOR + 0.004), w3([-0.44, 19.66], FLOOR + 0.004));
        tread(&mut k, w3([-0.44, 19.66], FLOOR + 0.004), w3([0.40, 19.66], FLOOR + 0.004), w3([0.40, 19.93], FLOOR + 0.17), w3([-0.44, 19.93], FLOOR + 0.17));
        k.wall(&[[-0.44, 19.93], [0.40, 19.93]], FLOOR + 0.16, TOP - 0.10, VOID);
        { let d = unit(sub(w3([0.0, 19.93], FLOOR + 0.17), w3([0.0, 19.66], FLOOR + 0.004))); let f = Fr { o: w3([-0.02, 19.67], FLOOR + 0.02), u: [0.0, -1.0, 0.0], v: d, n: cross([0.0, -1.0, 0.0], d) };
            let p = k.part(By::Ctl(ctl::PEDAL as u8), true, f.o, f.u, 0.10, 0.02, 0); k.on(p); k.block(&f, [-0.10, 0.0, 0.012], [0.10, 0.22, 0.022], 0.004, RUBBER); if near { for j in 0..7 { let y = 0.02 + j as f32 * 0.029; k.block(&f, [-0.088, y, 0.021], [0.088, y + 0.012, 0.0255], 0.001, RUBBER); } } k.on(0); k.grip(ctl::PEDAL, f.at(0.0, 0.11, 0.03), 0.10); }

        // ------ on the panels. The radio at the left end
        let f = fr(1); let w = wide(1); k.screen(&f, w * 0.5 - 0.02, 0.185, 0.155, 0.050, 0, [6, 0]); let g = f.to(w * 0.5 + 0.0, 0.085);
        if near { for i in 0..4 { for j in 0..3 { k.key(&g.to(0.075 + i as f32 * 0.021, 0.024 - j as f32 * 0.021), 0.008, 0.001, 20 + (j * 4 + i) as u8 % 12); } } k.block(&g, [-0.16, -0.032, 0.0], [0.045, 0.034, 0.002], 0.0015, BEZEL); for x in 0..3 { k.s.lathe(g.at(-0.13 + x as f32 * 0.055, 0.0, 0.002), g.n, &[[0.0, 0.016], [0.014, 0.014], [0.016, 0.012], [0.016, 0.0]], KNOB); } }
        // the timetable's screen, two lamps by it
        let f = fr(2); let w = wide(2); k.screen(&f, w * 0.5 + 0.035, 0.137, 0.216, 0.162, 1, [10, 7]);
        k.button(&f, 0.052, 0.205, 0.0105, BLUE, None, lamp::HIGH, 64, "HIGH BEAM"); k.button(&f, 0.052, 0.150, 0.0105, RED, None, lamp::PARK, 64, "PARKING"); k.button(&f, 0.052, 0.095, 0.0105, BLUE, None, lamp::STOP, 64, "STOP REQ.");
        // the speed, the eight lamps to its right
        let f = fr(3); let w = wide(3); k.screen(&f, w * 0.5 - 0.055, 0.137, 0.216, 0.162, 2, [0, 0]);
        for (n, (c, l, t)) in [(RED, lamp::LOCK, "TRACTION"), (YELLOW, lamp::VIGIL, "VIGILANCE"), (RED, lamp::FAULT, "FAULT"), (YELLOW, lamp::SLIP, "SLIP"), (WHITE, lamp::DOORS, "DOORS SHUT"), (YELLOW, lamp::HOLDING, "HOLDING"), (RED, lamp::DIRECTION, "DIRECTION"), (ORANGE, lamp::MAG, "TRACK BRAKE")].into_iter().enumerate() { k.button(&f, w - 0.108 + (n % 2) as f32 * 0.054, 0.228 - (n / 2) as f32 * 0.053, 0.0118, c, None, l, 64, t); }
        // the train's own screen
        let f = fr(4); let w = wide(4); k.screen(&f, w * 0.5, 0.137, 0.250, 0.1875, 3, [10, 8]);
        // the right wing: the gauges, the lit buttons, the switches
        let f = fr(5);
        k.gauge(&f, 0.075, 0.192, 0.050, 0, out::MAIN, out::PIPE); k.gauge(&f, 0.072, 0.070, 0.040, 1, out::CYL, out::CYL + 1);
        k.button(&f, 0.180, 0.225, 0.0130, RED, Some(ctl::PARK_ON), 0, 0, "PARKING ON"); k.button(&f, 0.262, 0.225, 0.0130, YELLOW, Some(ctl::MAG), 0, 1, "TRACK BRAKE"); k.button(&f, 0.344, 0.225, 0.0130, BLUE, Some(ctl::DESK), 0, 2, "DESK");
        k.button(&f, 0.180, 0.163, 0.0130, GREEN, Some(ctl::PARK_OFF), 0, 3, "PARKING OFF"); k.button(&f, 0.262, 0.163, 0.0130, ORANGE, Some(ctl::START), 0, 4, "ENGINES"); k.knob(&f, 0.344, 0.163, 0.0135, ctl::HEAD, 0.8, -0.8, "HEAD LAMPS");
        k.button(&f, 0.180, 0.101, 0.0130, WHITE, Some(ctl::TEST), 0, 5, "LAMP TEST"); k.knob(&f, 0.262, 0.101, 0.0135, ctl::CAB, 0.6, -0.6, "CAB LIGHT"); k.knob(&f, 0.344, 0.101, 0.0135, ctl::SALOON, 0.6, -0.6, "SALOON");
        k.button(&f, 0.180, 0.039, 0.0130, RED, Some(ctl::STOP), 0, 6, "STOP ENG."); k.knob(&f, 0.245, 0.039, 0.0105, ctl::DIM, 2.2, -2.2, "DIMMER"); k.knob(&f, 0.310, 0.039, 0.0105, ctl::WIPER, 0.8, -0.8, "WIPER"); k.knob(&f, 0.375, 0.039, 0.0105, ctl::HEAT, 0.6, -0.6, "HEATING");
        if near { for (u, v) in [(0.012, 0.012), (wide(5) - 0.02, 0.012), (0.03, 0.262), (wide(5) - 0.03, 0.262)] { k.s.lathe(f.at(u, v, 0.0), f.n, &[[0.0, 0.0045], [0.0015, 0.0040], [0.002, 0.002], [0.002, 0.0]], STEEL); } }
        // the ends: a loudspeaker's grille each, a knob for it, the handset on its hook at the left
        for i in [0usize, 6] { let f = fr(i); let c = if i == 0 { 0.10 } else { 0.27 }; if near { let n = 30; for (x, y, r) in [(c, 0.135, 0.075)] { let q = k.s.v(f.at(x, y, 0.001), f.n, GRILLE, [128, 128]); for j in 0..n { let (b, a) = (std::f32::consts::TAU * j as f32 / n as f32).sin_cos(); k.s.v(f.at(x + r * a, y + r * b, 0.001), f.n, GRILLE, [(128.0 + 120.0 * a) as u8, (128.0 + 120.0 * b) as u8]); } for j in 0..n { k.s.tri(q, q + 1 + j, q + 1 + (j + 1) % n); } } }
            if i == 6 { k.s.lathe(f.at(0.09, 0.10, 0.0), f.n, &[[0.0, 0.021], [0.004, 0.020], [0.004, 0.014], [0.030, 0.0125], [0.032, 0.010], [0.032, 0.0]], KNOB); } }
        { let f = fr(0).to(0.265, 0.135); k.block(&f, [-0.030, -0.095, 0.0], [0.030, 0.095, 0.012], 0.004, BEZEL); k.block(&f, [-0.019, -0.11, 0.030], [0.019, 0.11, 0.050], 0.007, KNOB); k.block(&f, [-0.026, 0.06, 0.014], [0.026, 0.115, 0.044], 0.008, KNOB); k.block(&f, [-0.026, -0.115, 0.014], [0.026, -0.06, 0.044], 0.008, KNOB);
            if near { let a = f.at(0.0, -0.115, 0.03); let line: Vec<V3> = (0..=240).map(|j| { let t = j as f32 / 240.0; let q = t * 24.0 * std::f32::consts::TAU; let c = add(a, [-0.02 * (t * 3.1).sin(), 0.03 * t, -0.30 * t]); add(c, [0.008 * q.cos(), 0.008 * q.sin(), 0.0]) }).collect(); k.s.fine = 14; k.s.tube(&line, 0.0022, RUBBER); k.s.fine = 26; } }

        // ------ on the worktop
        let f = Fr { o: [19.0, 0.0, TOP], u: [0.0, -1.0, 0.0], v: [1.0, 0.0, 0.0], n: [0.0, 0.0, 1.0] };
        k.lever(&f, -0.205, 0.580, 0.125, ctl::POWER, 0.46, -0.46, 0); k.say(&f, -0.205, 0.665, "POWER", 0.010); k.say(&f, -0.205, 0.496, "BRAKE", 0.010);
        let v = k.part(By::Ctl(ctl::VIGIL as u8), false, [0.0; 3], [0.0, 0.0, 1.0], 0.0, 0.0, lamp::VIGIL); let _ = v; k.grip(ctl::VIGIL, f.at(-0.205, 0.580, 0.155), 0.0);
        k.lever(&f, 0.255, 0.545, 0.150, ctl::VALVE, -0.40, 0.55, 1); k.say(&f, 0.310, 0.600, "RELEASE", 0.0092); k.say(&f, 0.312, 0.475, "TRAIN BRAKE", 0.0092);
        k.lever(&f, -0.500, 0.500, 0.095, ctl::HOLD, 0.45, -0.45, 1); k.say(&f, -0.500, 0.412, "SPEED HOLD", 0.0092);
        k.lever(&f, 0.590, 0.285, 0.080, ctl::REVERSER, 0.38, -0.38, 2); k.say(&f, 0.590, 0.345, "FORWARD", 0.0092); k.say(&f, 0.590, 0.225, "REVERSE", 0.0092);
        for (i, (c, s, t, p)) in [(ctl::DOOR_L, 7u8, "DOORS LEFT", GREEN), (ctl::DOOR_SHUT, 8, "CLOSE", RED), (ctl::DOOR_R, 9, "DOORS RIGHT", GREEN)].into_iter().enumerate() { k.button(&f, -0.045 + i as f32 * 0.062, 0.700, 0.0150, p, Some(c), 0, s, t); }
        for (i, (c, s, t)) in [(ctl::HORN_HI, 10u8, "HORN HIGH"), (ctl::HORN_LO, 11, "HORN LOW"), (ctl::SAND, 12, "SAND")].into_iter().enumerate() { k.button(&f, 0.420, 0.590 - i as f32 * 0.058, 0.0155, WHITE, Some(c), 0, s, t); }
        for (i, (c, s, t)) in [(ctl::SPEAK, 13u8, "SPEAK"), (ctl::WASH, 14, "WASH")].into_iter().enumerate() { k.button(&f, 0.690 + i as f32 * 0.075, 0.215 - i as f32 * 0.02, 0.0155, WHITE, Some(c), 0, s, t); }
        // the red mushroom at the left hand: struck down, it stays
        { let g = f.to(-0.720, 0.395); k.s.lathe(g.o, g.n, &[[0.0, 0.034], [0.002, 0.034], [0.002, 0.014]], YELLOW); let p = k.part(By::Ctl(ctl::EMERGENCY as u8), false, [0.0; 3], g.n, 0.0, -0.011, 0); k.on(p); k.s.lathe(g.o, g.n, &[[0.0, 0.011], [0.018, 0.011], [0.018, 0.022], [0.021, 0.0245], [0.027, 0.0240], [0.031, 0.0195], [0.033, 0.010], [0.0335, 0.0]], MUSHROOM); k.on(0); k.grip(ctl::EMERGENCY, g.at(0.0, 0.0, 0.026), 0.028); k.say(&g, 0.0, -0.046, "EMERGENCY", 0.0092); }
        // the seams between the desk's pieces, the microphone on its stalk, the radio set on the hood, the breakers by the right knee
        if near {
            for (a, b) in [([-0.60f32, 19.255], [-0.52, 19.700]), ([0.36, 19.300], [0.44, 19.700])] { let u = unit(w3([b[0] - a[0], b[1] - a[1]], 0.0)); let g = Fr { o: w3(a, TOP), u: cross(u, [0.0, 0.0, 1.0]), v: u, n: [0.0, 0.0, 1.0] }; let l = (b[0] - a[0]).hypot(b[1] - a[1]); k.quad(&g, [-0.0012, 0.0, 0.0012, l], 0.0005, VOID, [0; 4], false); }
            let line: Vec<V3> = (0..=16).map(|j| { let t = j as f32 / 16.0; w3([0.50 - 0.36 * t - 0.05 * (t * 3.14).sin(), 19.90 - 0.03 * t], 2.652 + 0.13 * (t * 1.9).sin()) }).collect(); k.s.tube(&line, 0.0042, RUBBER); let e = line[16]; let d = unit(sub(line[16], line[15])); k.s.lathe(e, d, &[[-0.004, 0.0], [-0.004, 0.010], [0.004, 0.0135], [0.042, 0.0135], [0.046, 0.011], [0.046, 0.0]], KNOB); k.s.lathe(line[0], [0.0, 0.0, 1.0], &[[-0.01, 0.019], [0.012, 0.017], [0.016, 0.007]], KNOB);
        }
        { let g = Fr { o: w3([-0.90, 19.66], TOP + RISE + 0.042), u: unit(w3([0.75, 0.62], 0.0)), v: [0.0, 0.0, 1.0], n: unit(cross(unit(w3([0.75, 0.62], 0.0)), [0.0, 0.0, 1.0])) }; k.block(&g, [-0.125, 0.0, -0.17], [0.125, 0.068, 0.0], 0.005, KNOB); k.block(&g, [-0.075, 0.022, 0.0], [0.045, 0.056, 0.0015], 0.0, VOID); if near { for i in 0..4 { for j in 0..3 { k.key(&g.to(0.062 + i as f32 * 0.0135, 0.016 + j as f32 * 0.0165), 0.0052, 0.0, 20 + (j * 4 + i) as u8); } } k.s.lathe(g.at(-0.10, 0.036, 0.0), g.n, &[[0.0, 0.013], [0.014, 0.012], [0.015, 0.0]], KNOB); } }
        if near { let u = unit(w3([0.20, -0.12], 0.0)); let g = Fr { o: w3([0.66, 19.145], 2.06), u, v: [0.0, 0.0, 1.0], n: cross(u, [0.0, 0.0, 1.0]) }; k.block(&g, [-0.085, -0.022, 0.0], [0.085, 0.022, 0.003], 0.001, RIM); for i in 0..4 { let x = -0.06 + i as f32 * 0.04; k.s.lathe(g.at(x, 0.0, 0.003), g.n, &[[0.0, 0.011], [0.006, 0.010], [0.006, 0.0]], KNOB); k.block(&g.to(x, 0.0), [-0.0022, -0.010, 0.008], [0.0022, 0.010, 0.016], 0.001, KNOB); }
            for (u0, u1) in [(-0.10, 0.10)] { k.quad(&g, [u0, -0.30, u1, -0.0585], 0.0006, PANEL, [0; 4], false); } }
        for s in [&mut k.s, &mut k.d] { for x in s.p.iter_mut().step_by(3) { *x += ON; } }
        for p in &mut k.parts { p.pivot[0] += ON; } for g in &mut k.grips { g.1[0] += ON; }
        crate::cab::blind(&mut k, cab); if cab { crate::cab::fit(&mut k, near); }
        k
    }

    pub fn count(&self) -> usize { self.parts.len() }
    /// the blind's hold goes with its bar
    pub fn blind(&mut self, t: f32) { for g in &mut self.grips { if g.0 as usize == ctl::BLIND { g.1 = crate::cab::blind_at(t); } } }
    /// what the shader needs of each part once: (what it turns about, 1 if it slides), (the line it moves along or about)
    pub fn table(&self) -> Vec<f32> { let m = |p: V3| [p[0], p[2], -p[1]]; self.parts.iter().flat_map(|p| { let (a, b) = (m(p.pivot), m(p.axis)); [a[0], a[1], a[2], if p.long { 2.0 } else if p.turn { 0.0 } else { 1.0 }, b[0], b[1], b[2], 0.0] }).collect() }
    /// each part's place (rad or m), light (0 to 1) and glow under the hand, into `o` four to a part
    pub fn state(&self, block: &[f32], c: &[f32], under: i32, o: &mut [f32]) {
        let lamps = block[out::LAMPS] as u32; let live = block[out::LIVE] > 0.5; let test = c[ctl::TEST] > 0.5;
        for (k, p) in self.parts.iter().enumerate() {
            let (mut at, mut lit, mut hand) = (0.0f32, 0.0f32, 0.0f32);
            match p.by {
                By::Ctl(i) => { let i = i as usize; let r = RANGE[i]; at = ((c[i] - r[0]) / (r[1] - r[0])).clamp(0.0, 1.0); if i as i32 == under { hand = 1.0; }
                    if !p.turn && live { let on = match i { ctl::DESK => 1.0, ctl::PARK_ON => (block[out::PARK] > 0.5) as u32 as f32, ctl::PARK_OFF => (block[out::PARK] < 0.05) as u32 as f32, ctl::START => (block[out::ENGINES] > 2.5) as u32 as f32, ctl::STOP => (block[out::ENGINES] < 0.5) as u32 as f32, ctl::DOOR_L => (block[out::DOOR_L] > 0.0) as u32 as f32, ctl::DOOR_R => (block[out::DOOR_R] > 0.0) as u32 as f32, ctl::DOOR_SHUT => (block[out::DOORS] > 1.5) as u32 as f32, _ => (c[i] > 0.5) as u32 as f32 }; lit = if test { 1.0 } else { 0.06 + 0.94 * on }; } }
                By::Out(i, s) => at = (block[i as usize] * s).clamp(0.0, 1.05), By::None => {} }
            if p.lamp != 0 { lit = if lamps & p.lamp != 0 { 1.0 } else { 0.0 }; }
            o[k * 4] = p.lo + (p.hi - p.lo) * at; o[k * 4 + 1] = lit; o[k * 4 + 2] = hand; o[k * 4 + 3] = if p.lamp != 0 && !p.turn { 1.0 } else { 0.0 };
        }
    }
    /// which control a line of sight meets first (car axes, x forward, y left, z up), or -1
    pub fn pick(&self, from: V3, d: V3, c: &[f32]) -> i32 {
        let d = unit(d); let (mut best, mut far) = (-1, 3.0f32);
        for &(k, p, r) in &self.grips { let _ = c; let q = sub(p, from); let t = dot(q, d); if t < 0.05 || t > far + 0.05 { continue; } let m = sub(q, mul(d, t)); let off = dot(m, m).sqrt(); if off < r + 0.003 { let near = t + off * 0.5; if near < far { far = near; best = k as i32; } } }
        best
    }
    /// where a control's handle is (the first of its grips), for the page's own marks
    pub fn place(&self, c: usize) -> V3 { self.grips.iter().find(|g| g.0 as usize == c).map_or([0.0; 3], |g| g.1) }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// it stands inside the nose, faces outward, no corner is lost, every control has a part and a place to take hold of
    #[test]
    fn desk() {
        for l in 0..2 { let k = Desk::make(l, false); println!("desk level {l}: {} + {} triangles, {} parts", k.s.i.len() / 3, k.d.i.len() / 3, k.parts.len()); assert!(k.parts.len() < 128);
            for s in [&k.s, &k.d] { for p in s.p.chunks(3) { assert!(p.iter().all(|v| v.is_finite()) && p[0] > 19.1 && p[0] < 20.7 && p[1].abs() < 1.39 && p[2] > 1.6 && p[2] < 3.46, "{p:?}"); }
                let mut bad = 0; for t in s.i.chunks(3) { let g = |a: &Vec<f32>, q: u32| { let o = q as usize * 3; [a[o], a[o + 1], a[o + 2]] }; let c = cross(sub(g(&s.p, t[1]), g(&s.p, t[0])), sub(g(&s.p, t[2]), g(&s.p, t[0]))); if dot(c, c).sqrt() < 1e-9 { continue; } if dot(unit(c), add(g(&s.n, t[0]), add(g(&s.n, t[1]), g(&s.n, t[2])))) < 0.0 { bad += 1; if bad % 40 == 1 { println!("  turned {:?} paint {}", g(&s.p, t[0]), s.a[t[0] as usize * 4]); } } } println!("  {bad} turned"); assert!(bad * 400 < s.i.len() / 3); }
            for c in 0..ctl::N { assert!(k.parts.iter().any(|p| matches!(p.by, By::Ctl(i) if i as usize == c)), "no part for {}", NAMES[c]); assert!(k.grips.iter().any(|g| g.0 as usize == c), "no grip for {}", NAMES[c]); }
            // each control is met by a look straight at it from the driver's eye (the button in the lever's grip and the pedal under the desk are keys)
            for c in 0..ctl::N { if c == ctl::VIGIL || c == ctl::PEDAL { continue; } let p = k.place(c); let got = k.pick(EYE, sub(p, EYE), &[0.0; ctl::N]); assert_eq!(got, c as i32, "{} hides {}", NAMES[got.max(0) as usize], NAMES[c]); } }
    }
}
