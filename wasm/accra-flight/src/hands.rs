//! The pilot's hands: what the keys, a gamepad and the mouse do to the flight deck's controls (wasm/accra-cockpit), the autopilot behind its panel, and how every part of the deck stands for the picture. The train's
//! way (wasm/accra-train hands.rs): the page hands over events, nothing is decided there. The autopilot moves the same stick and levers a hand would, through the help.
use crate::{fly::*, help::phase, jet, v3::V};
use accra_cockpit::{self as ck, ctl::*, part, Grip, BITS, PARTS};
pub const KT: f32 = 1.943_84; pub const FT: f32 = 3.280_84;
/// what the page is told: nothing; the autopilot let go; a warning began
pub mod told { pub const LET_GO: u32 = 1; pub const WARNS: u32 = 2; pub const CLICK: u32 = 4; pub const REFUSED: u32 = 8; }
/// the map's ranges (nautical miles)
pub const RANGES: [f32; 5] = [2.5, 5.0, 10.0, 20.0, 40.0];
fn wrap(a: f32) -> f32 { let t = a.rem_euclid(std::f32::consts::TAU); if t > std::f32::consts::PI { t - std::f32::consts::TAU } else { t } }

pub struct Hands {
    /// every control's value: lit or on 0 or 1, knobs in knots, degrees, feet, feet a minute
    pub c: [f32; N], pub under: i32, pub held: i32, pub said: i32, pub told: u32, grips: Vec<Grip>, pub state: [f32; PARTS * 4],
    stick: [f32; 2], feet: f32, back: f32, drag: f32, quiet: bool, warned: bool, blink: f32, lent: u32, sum: f32, pub fuel: f32, pressed: f32,
}
impl Default for Hands { fn default() -> Self {
    let mut c = [0.0; N]; c[SET_SPEED] = 250.0; c[SET_HEIGHT] = 3000.0; c[RANGE] = 2.0; c[DIM] = 0.8; c[FLOOD] = 0.35; c[SMOKING] = 1.0; c[BELTS] = 1.0; c[DOME] = 0.0;
    Hands { c, under: -1, held: -1, said: -1, told: 0, grips: ck::grips(), state: [0.0; PARTS * 4], stick: [0.0; 2], feet: 0.0, back: 0.0, drag: 0.0, quiet: false, warned: false, blink: 0.0, lent: 0, sum: 0.0, fuel: 3200.0, pressed: 0.0 } } }
/// how near a line of sight (`o` along the unit `d`) comes to a grip's: (how far off it, how far along)
fn near(o: ck::P, d: ck::P, a: ck::P, b: ck::P) -> (f32, f32) {
    let u = ck::add(b, ck::mul(a, -1.0)); let w = ck::add(o, ck::mul(a, -1.0)); let (uu, ud, uw, dw) = (ck::dot(u, u).max(1e-9), ck::dot(u, d), ck::dot(u, w), ck::dot(d, w)); let k = uu - ud * ud;
    let s = (if k > 1e-9 { (uw - ud * dw) / k } else { 0.0 }).clamp(0.0, 1.0); let p = ck::add(a, ck::mul(u, s)); let t = ck::dot(d, ck::add(p, ck::mul(o, -1.0))).max(0.0); let e = ck::add(ck::add(o, ck::mul(d, t)), ck::mul(p, -1.0)); (ck::dot(e, e).sqrt(), t)
}
impl Hands {
    /// a place as its part stands now
    fn moved(&self, k: usize, p: ck::P) -> ck::P { let (mut p, mut k) = (p, k); while k > 0 { let q = ck::of(k); let a = self.state[k * 4]; p = if q.slides { ck::add(p, ck::mul(q.k, a)) } else { ck::turn(p, q.o, q.k, a) }; k = q.on; } p }
    /// the control a line of sight is on, in the model's axes (-1: none)
    pub fn pick(&self, o: ck::P, d: ck::P) -> i32 {
        let (mut best, mut at) = (f32::MAX, -1); for g in &self.grips { let (e, t) = near(o, d, self.moved(g.part, g.a), self.moved(g.part, g.b)); if e > g.r || t > 1.9 { continue; } let w = t + e / g.r * 0.05; if w < best { best = w; at = g.ctl as i32; } } at
    }
    pub fn down(&mut self, f: &mut Fly) -> i32 {
        self.held = self.under; if self.held < 0 { return -1; } let c = self.held as usize; self.said = c as i32; self.drag = 0.0; self.stick = [0.0; 2]; self.feet = 0.0; self.back = 0.0;
        match c { REVERSE => self.back = 1.0, GEAR => { f.c[inp::GEAR] = 1.0 - f.c[inp::GEAR].round(); self.told |= told::CLICK; } PILOT..=CLIMB | WARNING | CAUTION | HORN | PARK | LAND_L..=EMERGENCY | DOME => self.press(f, c), _ => {} } self.held
    }
    /// the pointer moved by so much (px, down the page is more)
    pub fn drag(&mut self, f: &mut Fly, dx: f32, dy: f32) {
        if self.held < 0 { return; } let c = self.held as usize;
        match c {
            YOKE => { self.stick[0] = (self.stick[0] + dx / 130.0).clamp(-1.0, 1.0); self.stick[1] = (self.stick[1] + dy / 130.0).clamp(-1.0, 1.0); }
            PEDALS | TILLER => self.feet = (self.feet + dx / 110.0).clamp(-1.0, 1.0), THRUST => f.c[inp::THRUST] = (f.c[inp::THRUST] - dy / 260.0).clamp(0.0, 1.0), SPOILERS => self.c[SPOILERS] = (self.c[SPOILERS] + dy / 140.0).clamp(0.0, 1.0),
            TRIM => self.c[TRIM] = (-dy).signum() * (dy.abs() > 0.5) as u32 as f32,
            FLAPS | RANGE | SET_SPEED..=SET_CLIMB | DIM | FLOOD => { self.drag -= dy; let step = if c == FLAPS { 26.0 } else if c == RANGE { 30.0 } else { 7.0 }; while self.drag.abs() > step { let s = self.drag.signum(); self.drag -= s * step; self.notch(f, c, if c == FLAPS { -s } else { s }); } }
            _ => {}
        }
    }
    pub fn up(&mut self) { if self.held == TRIM as i32 { self.c[TRIM] = 0.0; } self.held = -1; self.stick = [0.0; 2]; self.feet = 0.0; self.back = 0.0; }
    /// the wheel a notch over a control; false: there is none there
    pub fn wheel(&mut self, f: &mut Fly, by: f32) -> bool { if self.under < 0 { return false; } let c = self.under as usize; self.said = c as i32; match c { THRUST => f.c[inp::THRUST] = (f.c[inp::THRUST] + by * 0.05).clamp(0.0, 1.0), SPOILERS => self.c[SPOILERS] = (self.c[SPOILERS] - by * 0.25).clamp(0.0, 1.0), FLAPS => self.notch(f, c, -by), _ => self.notch(f, c, by) } true }
    fn notch(&mut self, f: &mut Fly, c: usize, by: f32) {
        let v = &mut self.c[c];
        match c { SET_SPEED => *v = (*v + by * 2.0).clamp(120.0, 340.0), SET_HEADING => *v = (((*v / 5.0).round() + by) * 5.0).rem_euclid(360.0), SET_HEIGHT => *v = (*v + by * 100.0).clamp(0.0, 20_000.0), SET_CLIMB => { *v = (*v + by * 100.0).clamp(-3000.0, 3000.0); } RANGE => *v = (*v + by).clamp(0.0, 4.0), DIM => *v = (*v + by * 0.05).clamp(0.05, 1.0), FLOOD => *v = (*v + by * 0.05).clamp(0.0, 1.0),
            FLAPS => { if f.help & help::FLAPS != 0 { f.help &= !help::FLAPS; f.c[inp::FLAPS] = f.o[out::LEVER]; } f.c[inp::FLAPS] = (f.c[inp::FLAPS] + by).clamp(0.0, 5.0); } _ => return }
        self.told |= told::CLICK;
    }
    /// a key pressed or a switch thrown
    pub fn press(&mut self, f: &mut Fly, c: usize) {
        self.told |= told::CLICK; self.pressed = 0.14; self.said = c as i32; let o = f.o; let air = o[out::WHEELS] == 0.0;
        match c {
            PILOT => if self.c[PILOT] > 0.5 { self.let_go(f, false); } else if air && o[out::GROUND] > 60.0 && !f.wrecked {
                    self.c[PILOT] = 1.0; self.lent = !f.help & help::STICK; f.help |= help::STICK; self.sum = f.c[inp::THRUST];
                    if self.c[HEADING] + self.c[APPROACH] < 0.5 { self.c[HEADING] = 1.0; self.c[SET_HEADING] = (o[out::HEADING].to_degrees().rem_euclid(360.0)).round() % 360.0; }
                    if self.c[HEIGHT] + self.c[CLIMB] < 0.5 { self.c[HEIGHT] = 1.0; self.c[SET_HEIGHT] = (o[out::HEIGHT] * FT / 100.0).round() * 100.0; } if self.c[SPEED] < 0.5 { self.c[SPEED] = 1.0; self.c[SET_SPEED] = (o[out::SPEED] * KT).round().clamp(140.0, 250.0); }
                } else { self.told |= told::REFUSED; },
            SPEED => { self.c[SPEED] = 1.0 - self.c[SPEED]; self.sum = f.c[inp::THRUST]; }
            HEADING => { self.c[HEADING] = 1.0; self.c[APPROACH] = 0.0; }
            APPROACH => { let [along, ..] = f.line(); let off = wrap(o[out::TRACK] - f.runway.way); if self.c[APPROACH] > 0.5 { self.c[APPROACH] = 0.0; self.c[HEADING] = 1.0; self.c[SET_HEADING] = o[out::HEADING].to_degrees().rem_euclid(360.0).round() % 360.0; } else if along < -1500.0 && off.abs() < 1.9 { self.c[APPROACH] = 1.0; self.c[HEADING] = 0.0; } else { self.told |= told::REFUSED; } }
            HEIGHT => { self.c[HEIGHT] = 1.0; self.c[CLIMB] = 0.0; self.c[SET_HEIGHT] = (o[out::HEIGHT] * FT / 100.0).round() * 100.0; }
            CLIMB => { self.c[CLIMB] = 1.0; self.c[HEIGHT] = 0.0; self.c[SET_CLIMB] = (o[out::CLIMB] * FT * 60.0 / 100.0).round() * 100.0; }
            WARNING => self.quiet = true, CAUTION => self.c[CAUTION] = 0.0, HORN => self.quiet = true, _ => self.c[c] = 1.0 - self.c[c],
        }
    }
    /// the autopilot off; `loud`: of itself, which is told
    fn let_go(&mut self, f: &mut Fly, loud: bool) { if loud { self.said = -1; } if self.c[PILOT] < 0.5 { return; } self.c[PILOT] = 0.0; self.c[SPEED] = 0.0; self.c[APPROACH] = 0.0; self.c[HEADING] = 0.0; self.c[HEIGHT] = 0.0; self.c[CLIMB] = 0.0; f.help &= !self.lent; self.lent = 0; if loud { self.c[CAUTION] = 1.0; self.told |= told::LET_GO; } }
    /// set down somewhere else: nothing held, the autopilot off
    pub fn fresh(&mut self, f: &mut Fly) { self.let_go(f, false); self.up(); self.c[CAUTION] = 0.0; self.c[PARK] = 0.0; self.c[SPOILERS] = 0.0; self.quiet = false; self.warned = false; self.c[SET_HEADING] = f.runway.way.to_degrees().rem_euclid(360.0).round(); }

    /// a frame: what is asked (bank, pitch, rudder, lever, brake, trim; -1 to 1), `seated` a pilot has the controls
    pub fn step(&mut self, f: &mut Fly, asked: [f32; 6], seated: bool, dt: f32) {
        let o = f.o; let ground = o[out::WHEELS] >= 2.0; let [mut bank, mut pitch, mut rudder, mut lever, mut brake, trim] = asked;
        if !seated { bank = 0.0; pitch = 0.0; rudder = 0.0; lever = 0.0; brake = if ground { 1.0 } else { 0.0 }; if self.held >= 0 { self.up(); } }
        bank += self.stick[0]; pitch += self.stick[1]; rudder += self.feet; if self.back > 0.5 { lever = -1.0; }
        if self.c[PILOT] > 0.5 { let hand = bank.abs().max(pitch.abs()) > 0.3; if f.wrecked || ground || (o[out::STALLED] > 0.5) { self.let_go(f, true); } else if hand { self.let_go(f, true); } else { self.pilot(f, &mut bank, &mut pitch); } }
        if self.c[SPEED] > 0.5 && !ground { if lever != 0.0 { self.c[SPEED] = 0.0; } else { let miss = self.c[SET_SPEED] / KT - o[out::SPEED]; self.sum = (self.sum + miss * 0.018 * dt).clamp(0.0, 1.0); let to = (self.sum + miss * 0.07).clamp(0.0, 1.0); toward(&mut f.c[inp::THRUST], to, 0.35 * dt); } }
        if f.push != 0.0 { if lever > 0.0 || !ground { f.push = 0.0; } else { lever = 0.0; brake = 0.0; self.c[PARK] = 0.0; } }
        // (a key is a stick moved over at a hand's speed, not thrown; the mouse's hand is its own)
        let mine = self.held == YOKE as i32; let by = |v: f32, quick: f32, back: f32| if mine { 20.0 } else if v != 0.0 { quick } else { back } * dt;
        toward(&mut f.c[inp::BANK], bank.clamp(-1.0, 1.0), by(bank, 2.6, 5.0)); toward(&mut f.c[inp::PITCH], pitch.clamp(-1.0, 1.0), by(pitch, 2.2, 5.0)); toward(&mut f.c[inp::RUDDER], rudder.clamp(-1.0, 1.0), 3.0 * dt);
        f.c[inp::THRUST] = (f.c[inp::THRUST] + lever * dt * 0.9).clamp(0.0, 1.0); let back = ground && lever < 0.0 && f.c[inp::THRUST] <= 0.0;
        if self.c[PARK] > 0.5 { if seated && f.c[inp::THRUST] > 0.25 && f.help & help::STICK != 0 { self.c[PARK] = 0.0; } else if ground { brake = 1.0; } }
        toward(&mut f.c[inp::BRAKE], if back { 1.0 } else { brake.clamp(0.0, 1.0) }, 3.0 * dt); f.c[inp::REVERSE] = (back && o[out::SPEED] > 25.0) as u32 as f32;
        if ground && o[out::PHASE] as u32 == phase::RUN { self.c[SPOILERS] = 0.0; } f.c[inp::SPOILERS] = if !ground && asked[4] > 0.0 && seated { 1.0 } else { self.c[SPOILERS] }; f.c[inp::TRIM] = (trim + self.c[TRIM]).clamp(-1.0, 1.0);
        self.fuel = (self.fuel - (o[out::ENGINE] + o[out::ENGINE + 1]) * 0.28 * dt).max(0.0);
        // what is wrong: about to hit, stalled, low and slow with the wheels up
        let bare = o[out::WHEELS] == 0.0 && o[out::GEAR] < 0.5 && o[out::GROUND] < 220.0 && o[out::CLIMB] < -1.0 && o[out::SPEED] < 88.0; let bad = f.wrecked || o[out::STALLED] > 0.5 || bare; if !bad { self.quiet = false; self.warned = false; } else if !self.warned { self.warned = true; self.told |= told::WARNS; }
        self.blink = (self.blink + dt) % 0.6; self.pressed = (self.pressed - dt).max(0.0); self.c[WARNING] = (bad && !self.quiet && self.blink < 0.36) as u32 as f32; self.c[HORN] = (bare && !self.quiet) as u32 as f32; self.put(f);
    }
    fn pilot(&mut self, f: &mut Fly, bank: &mut f32, pitch: &mut f32) {
        const BANK: f32 = 0.785; const CLIMB_: f32 = 0.262; const DIVE: f32 = 0.21; let o = f.o; let level = o[out::SPEED].max(40.0); let [along, across, glide] = f.line(); let mut lean;
        let mut path = if self.c[CLIMB] > 0.5 { (self.c[SET_CLIMB] / FT / 60.0 / level).clamp(-0.12, 0.15) } else { let miss = self.c[SET_HEIGHT] / FT - o[out::HEIGHT]; (miss / (level * 6.0)).clamp(-0.07, 0.10) };
        if self.c[APPROACH] > 0.5 { let to = (-across * 0.0030).clamp(-0.55, 0.55); let off = wrap(o[out::TRACK] - f.runway.way); lean = (wrap(to - off) * 1.5).clamp(-0.44, 0.44);
            // (the slope is joined from below, or from above once in line)
            if glide > -12.0 && across.abs() < 900.0 && along < 200.0 { path = -0.0524 - (glide / (level * 6.0)).clamp(-0.05, 0.05); }
            if o[out::GROUND] < 30.0 { self.let_go(f, true); self.c[CAUTION] = 0.0; return; }
        } else { lean = (wrap(self.c[SET_HEADING].to_radians() - o[out::HEADING]) * 1.3).clamp(-0.44, 0.44); }
        if o[out::GROUND] < 90.0 { lean = lean.clamp(-0.2, 0.2); }
        *bank = lean / BANK; let p = path / if path > 0.0 { CLIMB_ } else { DIVE }; *pitch = if p.abs() < 0.051 { if (path * level).abs() < 0.15 { 0.0 } else { 0.0511 * p.signum() } } else { p }; 
    }
    /// every part as it stands: how far turned or moved, its lamp, the hand on it
    pub fn put(&mut self, f: &Fly) {
        let (o, c) = (&f.o, &f.c); let mut set = |k: usize, a: f32, l: f32, q: i32| { let u = (q >= 0 && (self.under == q || self.held == q)) as u32 as f32; self.state[k * 4] = a; self.state[k * 4 + 1] = l; self.state[k * 4 + 2] = u; };
        for i in 0..2 { set(part::COLUMN + i, -0.13 * c[inp::PITCH], 0.0, YOKE as i32); set(part::WHEEL + i, -1.05 * c[inp::BANK], 0.0, YOKE as i32); set(part::PEDAL + i, 0.055 * o[out::RUDDER] * if i == 0 { -1.0 } else { 1.0 }, 0.0, PEDALS as i32);
            set(part::THRUST + i, -0.36 + 0.74 * o[out::THRUST], 0.0, THRUST as i32); set(part::REVERSE + i, -0.9 * o[out::REVERSE], 0.0, REVERSE as i32); }
        set(part::SPOILERS, 0.38 - 0.76 * o[out::SPOILERS], 0.0, SPOILERS as i32); set(part::FLAPS, ck::flap_turn(o[out::LEVER]), 0.0, FLAPS as i32); set(part::GEAR, 0.42 - 0.84 * c[inp::GEAR], 0.0, GEAR as i32); set(part::TILLER, -1.3 * c[inp::RUDDER], 0.0, TILLER as i32); set(part::COMPASS, o[out::HEADING], 0.0, -1);
        for (k, q) in BITS.iter().enumerate() { let v = self.c[q.ctl]; let (a, l) = match q.kind { ck::Kind::Key => (if self.held == q.ctl as i32 { -ck::PRESS } else { 0.0 }, v.min(1.0)), ck::Kind::Toggle => (if q.ctl == TRIM { v * ck::THROW } else if v > 0.5 { ck::THROW } else { -ck::THROW }, 0.0),
                ck::Kind::Knob => (match q.ctl { SET_SPEED => -v * 0.09, SET_HEADING => -v.to_radians() * 2.0, SET_HEIGHT => -v * 0.0031, SET_CLIMB => -v * 0.0002, RANGE => 1.2 - v * 0.6, DIM | FLOOD => 2.3 - 4.6 * v, PARK => v * 1.35, _ => 0.0 }, 0.0) };
            set(part::BITS + k, a, l, q.ctl as i32); }
    }
    /// the line of sight through a place in the view (-1 to 1 each way), in the model's axes: from the eye's place and way in the jet's own
    pub fn sight(p: V, d: V, fov: f32, wide: f32, x: f32, y: f32) -> (ck::P, ck::P) { let t = (fov.to_radians() * 0.5).tan(); let r = d.cross(V(0.0, 0.0, 1.0)).unit(); let u = r.cross(d); let w = (d + r * (x * t * wide) + u * (y * t)).unit(); ([p.1, jet::AFT - p.0, p.2 + jet::UP], [w.1, -w.0, w.2]) }
    /// what a control is, and how it stands, in words
    pub fn words(&self, f: &Fly) -> String {
        if self.said < 0 { return String::new(); } let c = self.said as usize; let v = self.c[c]; let pc = |x: f32| format!("{:.0} %", x * 100.0); let lit = |t: &str| format!("{t}: {}", if v > 0.5 { "on" } else { "off" });
        match c { YOKE => "Yoke".into(), PEDALS => "Rudder pedals".into(), TILLER => "Nose wheel".into(), THRUST => format!("Thrust {}", pc(f.c[inp::THRUST])), REVERSE => "Reverse thrust: hold".into(), SPOILERS => format!("Spoilers {}", pc(v)), FLAPS => format!("Flaps {:.0}", jet::FLAPS[(f.c[inp::FLAPS] as usize).min(5)][0]),
            GEAR => if f.c[inp::GEAR] > 0.5 { "Wheels down" } else { "Wheels up" }.into(), PARK => lit("Parking brake"), TRIM => "Trim".into(), PILOT => if self.told & told::REFUSED != 0 { "Autopilot: in the air, above 200 feet".into() } else { lit("Autopilot") }, SPEED => lit("Speed held"), HEADING => "Heading held".into(), APPROACH => if v > 0.5 { "To the runway, by itself".into() } else { "Approach: face the runway first, 1 mile out or more".into() }, HEIGHT => format!("Height held at {:.0} feet", self.c[SET_HEIGHT]), CLIMB => "Climb held".into(),
            SET_SPEED => format!("Speed {v:.0} knots"), SET_HEADING => format!("Heading {v:.0}\u{b0}"), SET_HEIGHT => format!("Height {v:.0} feet"), SET_CLIMB => format!("{} {:.0} feet a minute", if v < 0.0 { "Down" } else { "Up" }, v.abs()), RANGE => format!("Map {} miles", RANGES[v as usize]), DIM => format!("Screens {}", pc(v)), FLOOD => format!("Panel light {}", pc(v)),
            WARNING | CAUTION | HORN => "Silenced".into(), LAND_L => lit("Left landing light"), LAND_N => lit("Nose landing light"), LAND_R => lit("Right landing light"), TAXI => lit("Taxi light"), SMOKING => lit("No smoking sign"), BELTS => lit("Seat belt sign"), EMERGENCY => lit("Emergency lights"), DOME => lit("Flight deck lamp"), _ => String::new() }
    }
    pub fn lit(&self, k: usize) -> f32 { self.c[k] }
}
#[cfg(test)]
mod tests {
    use super::*; use crate::eye;
    fn go(h: &mut Hands, f: &mut Fly, s: f32, a: [f32; 6]) { for _ in 0..(s * 60.0) as usize { h.step(f, a, true, 1.0 / 60.0); f.step(); f.step(); } }
    fn up() -> (Hands, Fly) { let mut f = Fly::new(); f.runway = Runway { at: [0.0, 0.0], way: 0.0, long: 3403.0, level: 0.0 }; f.aloft(0.0, 0.0, 900.0, 0.3, 110.0, 0.0, false); let mut h = Hands::default(); h.fresh(&mut f); (h, f) }
    /// the autopilot goes where its knobs say, and a hand on the yoke takes it back
    #[test]
    fn autopilot() {
        let (mut h, mut f) = up(); f.help = help::MOST & !help::STICK; f.step(); h.press(&mut f, PILOT); assert!(h.c[PILOT] > 0.5); h.c[SET_HEADING] = 250.0; h.c[SET_HEIGHT] = 4000.0; h.c[SET_SPEED] = 190.0; go(&mut h, &mut f, 110.0, [0.0; 6]);
        println!("heading {:.1}, {:.0} ft, {:.0} kt", f.o[out::HEADING].to_degrees().rem_euclid(360.0), f.o[out::HEIGHT] * FT, f.o[out::SPEED] * KT); assert!((f.o[out::HEADING].to_degrees().rem_euclid(360.0) - 250.0).abs() < 2.0 && (f.o[out::HEIGHT] * FT - 4000.0).abs() < 40.0 && (f.o[out::SPEED] * KT - 190.0).abs() < 4.0);
        h.press(&mut f, CLIMB); h.c[SET_CLIMB] = -1000.0; go(&mut h, &mut f, 20.0, [0.0; 6]); println!("{:.0} ft/min", f.o[out::CLIMB] * FT * 60.0); assert!((f.o[out::CLIMB] * FT * 60.0 + 1000.0).abs() < 120.0);
        go(&mut h, &mut f, 1.0, [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]); assert!(h.c[PILOT] < 0.5 && h.told & told::LET_GO != 0 && f.help & help::STICK == 0);
    }
    /// it comes in by itself, and the help sets it down
    #[test]
    fn approach() {
        for (x, hd) in [(-1800.0f64, 0.5f32), (900.0, -0.3)] { let (mut h, mut f) = up(); f.help = help::MOST; f.aloft(x, -11_000.0, 560.0, hd, 90.0, 0.0, false); f.step(); h.press(&mut f, PILOT); h.press(&mut f, APPROACH); assert!(h.c[APPROACH] > 0.5); h.c[SET_SPEED] = 145.0; go(&mut h, &mut f, 70.0, [0.0; 6]); f.c[inp::GEAR] = 1.0;
            let mut t = 0; while h.c[PILOT] > 0.5 && t < 200 { go(&mut h, &mut f, 1.0, [0.0; 6]); t += 1; } let [a, c, g] = f.line(); println!("lets go at {:.0} m up, {a:.0} along, {c:.1} across, {g:.1} off the slope", f.o[out::GROUND]); assert!(c.abs() < 8.0 && g.abs() < 6.0 && h.c[CAUTION] < 0.5);
            let mut t = 0; while f.o[out::SPEED] > 2.0 && t < 90 { let back = if f.o[out::WHEELS] >= 2.0 { -1.0 } else { 0.0 }; go(&mut h, &mut f, 1.0, [0.0, 0.0, 0.0, back, 0.0, 0.0]); t += 1; } println!("   down at {:.1} m/s, stands {:.0} m along", f.o[out::SINK], f.o[out::ALONG]); assert!(!f.wrecked && f.o[out::SINK] < 2.6); }
    }
    /// every control can be found by looking at it from one of the seats, and does something when it is used
    #[test]
    fn all_in_reach() {
        let mut f = Fly::new(); let mut h = Hands::default(); h.put(&f); let mut lost = Vec::new();
        for g in ck::grips() { let mut ok = false; for s in [1.0f32, -1.0] { let e = eye::captain(s); let e = [e.0, e.1, e.2]; for t in [0.5f32, 0.9, 0.1] { let p = h.moved(g.part, [0, 1, 2].map(|k| g.a[k] + (g.b[k] - g.a[k]) * t)); let d = ck::add(p, ck::mul(e, -1.0)); let l = ck::dot(d, d).sqrt(); ok |= h.pick(e, ck::mul(d, 1.0 / l)) == g.ctl as i32; } } if !ok { lost.push((g.ctl, g.part)); } }
        assert!(lost.is_empty(), "not found: {lost:?}");
        for c in [GEAR, PARK, LAND_L, LAND_N, LAND_R, TAXI, SMOKING, BELTS, EMERGENCY, DOME, SPEED] { let was = (h.c, f.c[inp::GEAR]); h.under = c as i32; h.down(&mut f); h.up(); assert!(was != (h.c, f.c[inp::GEAR]), "{c} does nothing"); }
        for c in [SET_SPEED, SET_HEADING, SET_HEIGHT, SET_CLIMB, RANGE, DIM, FLOOD, FLAPS, THRUST, SPOILERS] { let was = (h.c, f.c); h.under = c as i32; h.wheel(&mut f, if c == SPOILERS || c == FLAPS { -1.0 } else { 1.0 }); assert!(was != (h.c, f.c), "{c} does nothing"); let was = (h.c, f.c); h.down(&mut f); h.drag(&mut f, 0.0, if c == SPOILERS || c == FLAPS { 60.0 } else { -60.0 }); h.up(); assert!(was != (h.c, f.c), "{c} does not drag"); }
    }
    /// hauled and pushed by the mouse it flies as by the keys
    #[test]
    fn yoke_by_hand() { let (mut h, mut f) = up(); h.under = YOKE as i32; h.down(&mut f); h.drag(&mut f, 130.0, 0.0); go(&mut h, &mut f, 4.0, [0.0; 6]); assert!(f.o[out::BANK] > 0.6); h.up(); go(&mut h, &mut f, 6.0, [0.0; 6]); assert!(f.o[out::BANK].abs() < 0.03); }
    /// brakes hold, and let go when it is asked to leave
    #[test]
    fn parks() { let mut f = Fly::new(); let mut h = Hands::default(); h.press(&mut f, PARK); go(&mut h, &mut f, 2.0, [0.0; 6]); assert!(f.c[inp::BRAKE] > 0.9); go(&mut h, &mut f, 8.0, [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]); assert!(h.c[PARK] < 0.5 && f.o[out::SPEED] > 15.0); }
}
