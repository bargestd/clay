//! One aeroplane, 120 steps a second: a rigid body, the air on eight surfaces (each with its own speed, so turning damps itself and one wing can stall before the other), two engines, three
//! wheels on springs. The help (help.rs) only moves the same controls a hand would. No allocation; nothing is looked up but by index.
use crate::{help::Helper, jet::*, v3::{Q, V}};
pub const DT: f32 = 1.0 / 120.0;
pub const G: f32 = 9.81;
pub const AIR: f32 = 1.17;

/// what the hands hold
pub mod inp { pub const BANK: usize = 0; pub const PITCH: usize = 1; pub const RUDDER: usize = 2; pub const THRUST: usize = 3; pub const BRAKE: usize = 4; pub const GEAR: usize = 5; pub const FLAPS: usize = 6; pub const SPOILERS: usize = 7;
    pub const REVERSE: usize = 8; pub const TRIM: usize = 9; pub const N: usize = 10; }
/// what helps, a bit each
pub mod help { /** the stick asks for a bank and a climb */ pub const STICK: u32 = 1; /** flaps by the speed */ pub const FLAPS: u32 = 2; /** the sink held at the ground, spoilers and straight braking */ pub const LAND: u32 = 4;
    /** the nose lifted at its speed */ pub const LIFT: u32 = 8; /** drawn to the runway's line when the stick is let go before it */ pub const PATH: u32 = 16; pub const MOST: u32 = 31; }
/// what happened since it was last asked (sounds, shakes)
pub mod event { pub const TOUCH: u32 = 1; pub const LIFT: u32 = 2; pub const SCRAPE: u32 = 4; pub const CRASH: u32 = 8; pub const GEAR: u32 = 16; pub const STALL: u32 = 32; }
pub mod out {
    pub const SPEED: usize = 0; pub const CLIMB: usize = 1; pub const HEIGHT: usize = 2; pub const GROUND: usize = 3; pub const HEADING: usize = 4; pub const PITCH: usize = 5; pub const BANK: usize = 6; pub const ALPHA: usize = 7;
    pub const SLIP: usize = 8; pub const LOAD: usize = 9; pub const PATH: usize = 10; pub const ENGINE: usize = 11; /* and 12 */ pub const GEAR: usize = 13; pub const FLAPS: usize = 14; pub const SPOILERS: usize = 15; pub const AILERON: usize = 16;
    pub const ELEVATOR: usize = 17; pub const RUDDER: usize = 18; pub const TRIM: usize = 19; pub const WHEELS: usize = 20; pub const SQUASH: usize = 21; /* to 23 */ pub const ROLLED: usize = 24; pub const STEER: usize = 25; pub const STALLED: usize = 26;
    pub const WRECKED: usize = 27; pub const SINK: usize = 28; pub const THRUST: usize = 29; pub const PHASE: usize = 30; pub const LIFTOFF: usize = 31; pub const FLAPS_MOST: usize = 32; pub const ACROSS: usize = 33; pub const ALONG: usize = 34;
    pub const GLIDE: usize = 35; pub const TRACK: usize = 36; pub const REVERSE: usize = 37; pub const LEVER: usize = 38; pub const N: usize = 40; }

/// a runway: its near end's middle, the way it runs (rad clockwise from north), length, level
#[derive(Clone, Copy, Default)]
pub struct Runway { pub at: [f64; 2], pub way: f32, pub long: f32, pub level: f32 }

pub struct Fly {
    pub c: [f32; inp::N], pub help: u32, pub o: [f32; out::N], pub events: u32,
    pub at: [f64; 3], pub v: V, pub q: Q, pub w: V,
    /// the air's own way (m/s), and how rough it is (0 to 1)
    pub wind: V, pub rough: f32, gust: V, seed: u32,
    /// the ground under it: level, and how it rises to the east and north
    pub ground: [f32; 3], pub runway: Runway,
    /// the most speed near the ground and above 300 m (m/s): the city can be drawn no faster
    pub top: [f32; 2],
    pub engine: [f32; 2], pub gear: f32, pub flaps: f32, pub spoil: f32, /** aileron right, elevator up, rudder right: -1 to 1 */ pub s: [f32; 3], pub trim: f32, pub steer: f32,
    squash: [f32; 3], pub on: [bool; 3], rolled: f32, pub wrecked: bool, pub load: f32, pub alpha: f32, pub slip: f32, stalled: bool, pub air: f32,
    pub h: Helper,
    /** what stands about the field, a box each: west, south, east, north, foot, top. Near the ground only, and no more than a few dozen */ pub walls: Vec<[f32; 6]>,
    /** how the walls' own frame lies: where its middle is, and the cosine and sine of its turn from the east (a building that stands askew) */ pub lie: [f64; 4],
    /** the roofs under its nose, tips and tail (jet.rs REACH), as whoever knows the city last said; f32::MIN: none */ pub roofs: [f32; crate::jet::REACH.len()],
    /** a tug at the nose: the speed it holds it to (m/s, back is less than 0); 0: none */ pub push: f32,
}
pub fn toward(x: &mut f32, to: f32, by: f32) { *x += (to - *x).clamp(-by, by); }
fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// what the flap lever's stops give, between them too (`deg` as the flaps stand)
pub fn flap(deg: f32) -> [f32; 3] { let mut i = 0; while i < 4 && deg > FLAPS[i + 1][0] { i += 1; } let (a, b) = (&FLAPS[i], &FLAPS[i + 1]); let t = ((deg - a[0]) / (b[0] - a[0])).clamp(0.0, 1.0); [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, (deg).min(1.0)] }

impl Default for Fly { fn default() -> Self { Self::new() } }
impl Fly {
    pub fn new() -> Fly {
        let mut f = Fly { c: [0.0; inp::N], help: help::MOST, o: [0.0; out::N], events: 0, at: [0.0; 3], v: V::default(), q: Q::of(0.0, 0.0, 0.0), w: V::default(), wind: V::default(), rough: 0.0, gust: V::default(), seed: 1, ground: [0.0; 3],
            runway: Runway { long: 3403.0, ..Runway::default() }, top: [100.0, 129.0], engine: [0.0; 2], gear: 1.0, flaps: 0.0, spoil: 0.0, s: [0.0; 3], trim: 0.0, steer: 0.0, squash: [0.0; 3], on: [false; 3], rolled: 0.0, wrecked: false, load: 1.0, alpha: 0.0, slip: 0.0, stalled: false, air: 0.0, h: Helper::default(), walls: Vec::new(), lie: [0.0, 0.0, 1.0, 0.0], roofs: [f32::MIN; crate::jet::REACH.len()], push: 0.0 };
        f.stand(0.0, 0.0, 0.0); f
    }
    fn fresh(&mut self) { self.w = V::default(); self.gust = V::default(); self.s = [0.0; 3]; self.spoil = 0.0; self.steer = 0.0; self.wrecked = false; self.stalled = false; self.events = 0; self.rolled = 0.0; self.load = 1.0; self.air = 0.0; self.alpha = 0.0; self.slip = 0.0; self.c = [0.0; inp::N]; self.h = Helper::default(); self.push = 0.0; }
    pub fn floor(&self, x: f64, y: f64) -> f32 { self.ground[0] + self.ground[1] * (x - self.at[0]) as f32 + self.ground[2] * (y - self.at[1]) as f32 }
    /// on its wheels, still, engines idling, ready to go
    pub fn stand(&mut self, x: f64, y: f64, heading: f32) {
        self.fresh(); self.at = [x, y, self.ground[0] as f64 + UP as f64 + 0.02]; self.v = V::default(); self.q = Q::of(heading, 0.0, 0.0); self.engine = [0.22; 2]; self.gear = 1.0; self.c[inp::GEAR] = 1.0; self.c[inp::FLAPS] = 3.0; self.flaps = 20.0; self.trim = -0.25; self.on = [true; 3];
        for _ in 0..240 { self.c[inp::BRAKE] = 1.0; self.step(); } self.c[inp::BRAKE] = 0.0; self.events = 0; self.rolled = 0.0; self.h = Helper::default();
    }
    /// in the air: at a height (m), along a heading, so fast (m/s), so steep (rad), flaps and wheels as they are for it
    pub fn aloft(&mut self, x: f64, y: f64, z: f64, heading: f32, speed: f32, path: f32, landing: bool) {
        self.fresh(); self.at = [x, y, z]; let (stop, gear) = if landing { (5.0, 1.0) } else { (0.0, 0.0) }; self.c[inp::GEAR] = gear; self.gear = gear; self.c[inp::FLAPS] = stop; self.flaps = FLAPS[stop as usize][0];
        let lift = MASS * G / (0.5 * AIR * speed * speed * WING); let a = (lift - flap(self.flaps)[0]) / 4.9 - 0.06; self.q = Q::of(heading, path + a, 0.0); self.alpha = a;
        self.v = V(heading.sin() * path.cos(), heading.cos() * path.cos(), path.sin()) * speed; let t = if landing { 0.42 } else { 0.30 }; self.c[inp::THRUST] = t; self.engine = [0.22 + 0.78 * t; 2]; self.on = [false; 3]; self.trim = -0.1; self.air = 99.0; self.h.fly(path);
    }
    fn noise(&mut self) -> f32 { self.seed ^= self.seed << 13; self.seed ^= self.seed >> 17; self.seed ^= self.seed << 5; (self.seed >> 8) as f32 * (2.0 / 16_777_216.0) - 1.0 }

    /// a place in the walls' own frame
    pub fn among(&self, x: f64, y: f64) -> [f64; 2] { let [ox, oy, c, s] = self.lie; let (x, y) = (x - ox, y - oy); [x * c + y * s, y * c - x * s] }
    /// where its nose, tips and tail are (jet.rs REACH): east, north and up of each
    pub fn reach(&self) -> [[f64; 3]; crate::jet::REACH.len()] { let [f, l, u] = self.q.axes(); crate::jet::REACH.map(|p| { let r = f * p.0 + l * p.1 + u * p.2; [self.at[0] + r.0 as f64, self.at[1] + r.1 as f64, self.at[2] + r.2 as f64] }) }

    /// its nose, tips and tail against the roofs under them: in the air, or running off the field at speed (on its stand it has the gate's own links over its wings)
    fn roofed(&mut self) { if !self.wrecked && (!self.on.iter().any(|o| *o) || self.v.len() > 25.0) && self.roofs.iter().any(|r| *r > f32::MIN) && self.reach().iter().zip(&self.roofs).any(|(p, r)| (p[2] as f32) < *r) { self.crash(); } }
    /// its nose, tips and tail against what stands about: a knock at a walking pace stops it, anything faster wrecks it
    fn strike(&mut self, f: V, l: V, u: V) {
        if self.walls.is_empty() || self.v.len() < 0.05 { return; }
        for p in crate::jet::REACH { let r = f * p.0 + l * p.1 + u * p.2; let [x, y] = self.among(self.at[0] + r.0 as f64, self.at[1] + r.1 as f64).map(|v| v as f32); let z = (self.at[2] + r.2 as f64) as f32;
            for b in &self.walls { if x < b[0] || x > b[2] || y < b[1] || y > b[3] || z < b[4] || z > b[5] { continue; }
                // (only when it goes in, not when it is on its way out)
                let v = self.v + (f * self.w.0 + l * self.w.1 + u * self.w.2).cross(r); let (ax, ay) = ((x - b[0]).min(b[2] - x), (y - b[1]).min(b[3] - y)); let n = if ax < ay { V(if x - b[0] < b[2] - x { -1.0 } else { 1.0 }, 0.0, 0.0) } else { V(0.0, if y - b[1] < b[3] - y { -1.0 } else { 1.0 }, 0.0) };
                let (c, s) = (self.lie[2] as f32, self.lie[3] as f32); let n = V(n.0 * c - n.1 * s, n.0 * s + n.1 * c, 0.0);
                let into = -v.dot(n); if into <= 0.0 { continue; } if into > 3.0 { self.crash(); } self.v += n * (into * 1.02); self.w = self.w * 0.7; self.events |= event::SCRAPE; return; } }
    }

    pub fn step(&mut self) {
        for k in 0..inp::N { if !self.c[k].is_finite() { self.c[k] = 0.0; } }
        let [f, l, u] = self.q.axes(); let high = self.at[2] as f32 - self.floor(self.at[0], self.at[1]); let down = self.on[1] || self.on[2];
        // rough air, slower than the wing is long, and none of it at the ground
        if self.rough > 0.0 { let n = V(self.noise(), self.noise(), self.noise()); let k = DT / 1.3; self.gust = self.gust * (1.0 - k) + n * (k * 9.0 * self.rough * (high / 60.0).clamp(0.1, 1.0)); } else { self.gust = V::default(); }
        let wind = self.wind + self.gust; let va = self.v - wind; let vb = V(va.dot(f), va.dot(l), va.dot(u)); let speed = vb.len(); let press = 0.5 * AIR * speed * speed;
        self.alpha = if speed > 3.0 { (-vb.2).atan2(vb.0.max(0.01)) } else { 0.0 }; self.slip = if speed > 3.0 { (-vb.1 / speed).clamp(-1.0, 1.0).asin() } else { 0.0 };
        self.air = if down { 0.0 } else { self.air + DT };

        // the controls go where the hand or the help has them
        let a = crate::help::ask(self, f, l, u, speed, high, press); let c = self.c; let mut k = a;
        if self.wrecked { k.s = [0.0; 3]; k.thrust = 0.0; k.flaps = self.flaps; k.brake = 0.3; }
        for i in 0..3 { let rate = if i == 0 { 4.0 } else { 3.0 }; toward(&mut self.s[i], k.s[i].clamp(-1.0, 1.0), rate * DT); }
        self.trim = k.trim.clamp(-1.0, 0.6); toward(&mut self.steer, k.steer, 1.2 * DT); toward(&mut self.flaps, k.flaps, 5.0 * DT); toward(&mut self.spoil, k.spoil, 2.5 * DT);
        let was = self.gear; if c[inp::GEAR] > 0.5 || down { toward(&mut self.gear, 1.0, DT / 4.0); } else { toward(&mut self.gear, 0.0, DT / 4.0); } if was != self.gear && (was == 0.0 || was == 1.0) { self.events |= event::GEAR; }
        let limit = if high < 300.0 { self.top[0] } else { self.top[0] + (self.top[1] - self.top[0]) * ((high - 300.0) / 150.0).min(1.0) };
        let hold = ((limit + 2.0 - speed) / 6.0).clamp(0.0, 1.0); let back = c[inp::REVERSE] > 0.5 && down;
        for e in 0..2 { let to = if self.wrecked { 0.0 } else { 0.22 + 0.78 * k.thrust.clamp(0.0, 1.0) * if back { 0.8 } else { hold } }; toward(&mut self.engine[e], to, DT * 0.78 / SPOOL); }

        // ------------------------------------------------ the air on its surfaces
        let (mut force, mut turn) = (V::default(), V::default());
        let [dl, dd, slat] = flap(self.flaps); let near = { let t = 16.0 * (high - 0.5).max(0.2) / SPAN; t * t / (1.0 + t * t) }; let wash = 0.34; let mut dead = [0.0f32; 4];
        if speed > 0.5 {
            for (i, s) in SURFACES.iter().enumerate() {
                let v = vb + self.w.cross(s.at); let (x, n) = (v.0, v.dot(s.up)); let fast = (x * x + n * n).sqrt(); if fast < 0.5 { continue; }
                let mut a = (-n).atan2(x); let (mut add, mut drag, mut stall) = (0.0, 0.006, s.stall);
                match i {
                    0 | 1 => { add = dl * 1.28; stall += SLATS * slat; }
                    2 | 3 => { add = dl * 0.52 + AILERON * self.s[0] * if i == 2 { 1.0 } else { -1.0 }; stall += SLATS * slat; }
                    // (the tail flies in air the wing has turned down; less so near the ground)
                    4 | 5 => { a -= (wash * (a + 0.06) + 0.06 * dl) * near.max(0.35); add = -ELEVATOR * self.s[1] + TRIM * self.trim; }
                    6 => { add = RUDDER * self.s[2]; }
                    _ => {}
                }
                let b = a + s.set; let gone = smooth(stall, stall + 0.09, b) + smooth(0.24, 0.34, -b); let (sb, cb) = b.sin_cos();
                let lift = (s.slope * b.clamp(-0.5, 0.5) + add) * (1.0 - gone) + gone * (1.15 * 2.0 * sb * cb * if b.abs() < 0.9 { 1.15 } else { 1.0 }); let mut lift = lift;
                if i < 4 { lift *= 1.0 + 0.09 * (1.0 - near); lift *= 1.0 - self.spoil * if down { SPOILERS[1] } else { 0.18 }; dead[i] = gone; }
                drag += lift * lift / (std::f32::consts::PI * 0.80 * s.wide) * if i < 4 { near } else { 1.0 } + gone * 1.7 * sb * sb;
                let p = 0.5 * AIR * fast * fast * s.area; let way = V(x, 0.0, 0.0) + s.up * n; let push = (s.up * x - V(1.0, 0.0, 0.0) * n) * (1.0 / fast);
                let got = push * (p * lift) - way * (p * drag / fast); force += got; turn += s.at.cross(got);
            }
            // the rest of it: body, wheels, flaps, spoilers
            let rest = CLEAN - 0.006 + dd + GEAR * self.gear + SPOILERS[0] * self.spoil; let over = ((speed - limit - 3.0) * 0.012).clamp(0.0, 0.12);
            force += vb * (-press * WING * (rest + over) / speed);
        }
        let stalled = dead[0].max(dead[1]) > 0.5 && !down; if stalled && !self.stalled { self.events |= event::STALL; } self.stalled = stalled;
        for (e, at) in ENGINE.iter().enumerate() { let n = ((self.engine[e] - 0.22) / 0.78).max(0.0); let t = THRUST * 0.5 * (0.035 + 0.965 * n * (0.35 + 0.65 * n)) * if back { -REVERSE } else { BOOST } * (1.0 - 0.0018 * speed.min(300.0)) * if self.engine[e] < 0.1 { 0.0 } else { 1.0 }; let p = V(t, 0.0, 0.0); force += p; turn += at.cross(p); }

        // ------------------------------------------------ the ground
        let mut wf = V::default(); let up = V(-self.ground[1], -self.ground[2], 1.0).unit(); let world = |p: V| f * p.0 + l * p.1 + u * p.2; let own = |p: V| V(p.dot(f), p.dot(l), p.dot(u));
        let spin = world(self.w); let was = self.on; self.on = [false; 3]; let sink = -self.v.dot(up);
        if high < 20.0 {
            if self.gear > 0.95 { for (i, w) in WHEELS.iter().enumerate() {
                let r = world(w.at); let deep = self.floor(self.at[0] + r.0 as f64, self.at[1] + r.1 as f64) - (self.at[2] as f32 + r.2); self.squash[i] = deep.max(0.0); if deep <= 0.0 { continue; }
                let v = self.v + spin.cross(r); let n = (w.spring * deep - w.damp * v.dot(up)).clamp(0.0, 1.6e6); if n <= 0.0 { continue; } self.on[i] = true;
                let t = if i == 0 { self.steer } else { 0.0 }; let fore = f * t.cos() - l * t.sin(); let fore = (fore - up * fore.dot(up)).unit(); let side = up.cross(fore); let (along, across) = (v.dot(fore), v.dot(side));
                let grip = if self.wrecked { 0.5 } else { 0.85 }; let hard = if i == 0 { 0.012 } else { 0.012 + 0.48 * k.brake.clamp(0.0, 1.0) }; let fx = -n * hard * (along / 0.15).clamp(-1.0, 1.0);
                let fy = -n * grip * (across / (0.12 * along.abs()).max(0.15)).clamp(-1.0, 1.0); let p = up * n + fore * fx + side * fy; wf += p; turn += own(r.cross(p));
                if i == 1 { self.rolled += along * DT; }
            } }
            for p in SKIN { let r = world(p); let deep = self.floor(self.at[0] + r.0 as f64, self.at[1] + r.1 as f64) - (self.at[2] as f32 + r.2); if deep <= 0.0 { continue; }
                let v = self.v + spin.cross(r); let into = -v.dot(up); self.events |= event::SCRAPE; if into > 3.5 { self.crash(); }
                let n = (1.2e6 * deep + 9.0e4 * into).clamp(0.0, 2.5e6); let s = v - up * v.dot(up); let p = up * n - s * (n * 0.45 / s.len().max(0.3)); wf += p; turn += own(r.cross(p)); }
            self.strike(f, l, u);
            if self.push != 0.0 && self.on[0] && !self.wrecked { wf += f * (MASS * ((self.push - self.v.dot(f)) * 5.0).clamp(-0.7, 0.7)); }
        } else { self.squash = [0.0; 3]; }
        if (self.on[1] || self.on[2]) && !(was[1] || was[2]) && self.air > 0.5 { self.o[out::SINK] = sink; self.events |= event::TOUCH; if sink > 6.0 { self.crash(); } }
        if !(self.on[1] || self.on[2]) && (was[1] || was[2]) && speed > 30.0 { self.events |= event::LIFT; self.o[out::LIFTOFF] = self.rolled; }

        // ------------------------------------------------ on
        self.load = force.2 / (MASS * G) + wf.dot(u) / (MASS * G); let acc = world(force) * (1.0 / MASS) + wf * (1.0 / MASS) + V(0.0, 0.0, -G);
        self.v += acc * DT; for (i, d) in [self.v.0, self.v.1, self.v.2].into_iter().enumerate() { self.at[i] += (d * DT) as f64; }
        let w = self.w; let spun = V(TURN.0 * w.0, TURN.1 * w.1, TURN.2 * w.2); let t = turn - w.cross(spun); self.w += V(t.0 / TURN.0, t.1 / TURN.1, t.2 / TURN.2) * DT; let m = self.w.len(); if m > 4.0 { self.w = self.w * (4.0 / m); }
        self.q = self.q.on(self.w, DT);
        if self.at[2] as f32 - self.floor(self.at[0], self.at[1]) < 0.3 { self.at[2] = (self.floor(self.at[0], self.at[1]) + 0.3) as f64; self.v.2 = self.v.2.max(0.0); self.crash(); }
        self.roofed();
        self.write(f, l, u, speed, high, &k);
    }
    pub fn crash(&mut self) { if !self.wrecked { self.wrecked = true; self.events |= event::CRASH; } }
    /// where it is from the runway: along it from its near end, to its right, and how high over the slope of 3 degrees that meets it 300 m in
    pub fn line(&self) -> [f32; 3] { let r = &self.runway; let (dx, dy) = ((self.at[0] - r.at[0]) as f32, (self.at[1] - r.at[1]) as f32); let (s, c) = r.way.sin_cos(); let along = dx * s + dy * c; [along, dx * c - dy * s, self.at[2] as f32 - UP - r.level - (300.0 - along) * 0.0524] }
    fn write(&mut self, f: V, l: V, u: V, speed: f32, high: f32, k: &crate::help::Asked) {
        let o = &mut self.o; o[out::SPEED] = speed; o[out::CLIMB] = self.v.2; o[out::HEIGHT] = self.at[2] as f32 - UP; o[out::GROUND] = high - UP; o[out::HEADING] = f.0.atan2(f.1); o[out::PITCH] = f.2.clamp(-1.0, 1.0).asin(); o[out::BANK] = l.2.atan2(u.2);
        o[out::ALPHA] = self.alpha; o[out::SLIP] = self.slip; o[out::LOAD] = self.load; o[out::PATH] = self.v.2.atan2((self.v.0 * self.v.0 + self.v.1 * self.v.1).sqrt()); o[out::ENGINE] = self.engine[0]; o[out::ENGINE + 1] = self.engine[1]; o[out::GEAR] = self.gear; o[out::FLAPS] = self.flaps;
        o[out::SPOILERS] = self.spoil; o[out::AILERON] = self.s[0]; o[out::ELEVATOR] = self.s[1]; o[out::RUDDER] = self.s[2]; o[out::TRIM] = self.trim; o[out::WHEELS] = (self.on[0] as u32 + 2 * self.on[1] as u32 + 4 * self.on[2] as u32) as f32; for i in 0..3 { o[out::SQUASH + i] = self.squash[i]; }
        o[out::ROLLED] = self.rolled; o[out::STEER] = self.steer; o[out::STALLED] = self.stalled as u32 as f32; o[out::WRECKED] = self.wrecked as u32 as f32; o[out::THRUST] = k.thrust; o[out::PHASE] = k.phase as f32; o[out::FLAPS_MOST] = FLAPS[k.stop][3]; o[out::TRACK] = self.v.0.atan2(self.v.1); o[out::REVERSE] = (self.c[inp::REVERSE] > 0.5) as u32 as f32; o[out::LEVER] = k.stop as f32;
        let [a, x, g] = self.line(); let o = &mut self.o; o[out::ALONG] = a; o[out::ACROSS] = x; o[out::GLIDE] = g;
    }
}
