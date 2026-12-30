//! How the Pesa Link drives: one equation along the track at 120 steps a second (docs/research/railways/05 section 2, 04 section 7), and the rules
//! of its desk (docs/research/train/reports/cab.md). The player's hands, the helps and the automatic driver all move the same controls; nothing here
//! draws. No allocation after `new` and `set_line`; a step is a few hundred operations and looks nothing up but by index.
//! "Mine" marks a number no source gives.
use crate::doors::Doors;
pub const DT: f32 = 1.0 / 120.0;
const G: f32 = 9.81;

/// the desk's controls (their order is the block's the desk reads)
pub mod ctl {
    pub const POWER: usize = 0; pub const VALVE: usize = 1; pub const REVERSER: usize = 2; pub const HOLD: usize = 3; pub const EMERGENCY: usize = 4; pub const VIGIL: usize = 5;
    pub const DESK: usize = 6; pub const START: usize = 7; pub const STOP: usize = 8; pub const PARK_ON: usize = 9; pub const PARK_OFF: usize = 10; pub const MAG: usize = 11;
    pub const SAND: usize = 12; pub const DOOR_L: usize = 13; pub const DOOR_SHUT: usize = 14; pub const DOOR_R: usize = 15; pub const HORN_HI: usize = 16; pub const HORN_LO: usize = 17;
    pub const HEAD: usize = 18; pub const CAB: usize = 19; pub const SALOON: usize = 20; pub const DIM: usize = 21; pub const WIPER: usize = 22; pub const HEAT: usize = 23;
    pub const TEST: usize = 24; pub const PEDAL: usize = 25; pub const SPEAK: usize = 26; pub const WASH: usize = 27; pub const BLIND: usize = 28; pub const N: usize = 29;
}
/// each control's least, most and step (0: smooth); a control of step -1 springs back when let go
pub const RANGE: [[f32; 3]; ctl::N] = { let push = [0.0, 1.0, -1.0]; let sw = [0.0, 1.0, 1.0];
    [[-1.0, 1.0, 0.0], [0.0, 1.0, 0.0], [-1.0, 1.0, 1.0], [0.0, 120.0, 5.0], sw, push, sw, push, push, push, push, sw, push, push, push, push, push, push, [0.0, 2.0, 1.0], sw, sw, [0.0, 1.0, 0.0], [0.0, 2.0, 1.0], sw, push, push, push, push, [0.0, 1.0, 0.0]] };

/// the warning lamps, a bit each
pub mod lamp { pub const LOCK: u32 = 1; pub const FAULT: u32 = 2; pub const DOORS: u32 = 4; pub const STOP: u32 = 8; pub const VIGIL: u32 = 16; pub const SLIP: u32 = 32; pub const HOLDING: u32 = 64; pub const DIRECTION: u32 = 128;
    pub const HIGH: u32 = 256; pub const MAG: u32 = 512; pub const PARK: u32 = 1024; }
/// what happened since it was last asked (for the sounds)
/// from here on a vehicle is heavy (kg: the lightest of the game's lorries is 8,000, the heaviest of its pickups and trotros 2,400), and how fast a train must meet it (m/s)
const HEAVY: f32 = 6000.0; const CRAWL: f32 = 4.0;
pub mod event { pub const GEAR: u32 = 1; pub const ENGINE: u32 = 2; pub const DOORS_OPEN: u32 = 4; pub const DOORS_SHUT: u32 = 8; pub const VENT: u32 = 16; pub const BUZZER: u32 = 32; pub const STOOD: u32 = 64; pub const SLIP: u32 = 128; pub const LOCKED: u32 = 256; pub const OFF: u32 = 512; pub const BUMP: u32 = 1024; }
/// how it came off the rails (0: it is on them)
pub mod off { pub const BEND: u32 = 1; pub const END: u32 = 2; pub const BUFFERS: u32 = 3; pub const GAP: u32 = 4; pub const ASKED: u32 = 5; /** a heavy lorry or a bus on the crossing */ pub const STRUCK: u32 = 6; }
/// what helps the driver, a bit each
pub mod help { pub const VIGIL: u32 = 1; pub const GRIP: u32 = 2; pub const GUARD: u32 = 4; pub const DRIVER: u32 = 8; /** released doors wait for their own buttons */ pub const BUTTONS: u32 = 16; /** asked for power standing, it sets itself ready: desk, engines, doors, brakes, direction */ pub const READY: u32 = 32; }

/// the block the page and the desk read
pub mod out {
    pub const KMH: usize = 0; pub const ACC: usize = 1; pub const RPM: usize = 2; /* and 3 */ pub const GEAR: usize = 4; pub const PULL: usize = 5; pub const BRAKE: usize = 6; pub const RETARDER: usize = 7;
    pub const CYL: usize = 8; /* and 9 */ pub const PIPE: usize = 10; pub const MAIN: usize = 11; pub const DOOR_L: usize = 12; pub const DOOR_R: usize = 13; pub const DOORS: usize = 14; pub const LAMPS: usize = 15;
    pub const WARN: usize = 16; pub const LOCK: usize = 17; pub const LIMIT: usize = 18; pub const NEXT_LIMIT: usize = 19; pub const TO_LIMIT: usize = 20; pub const STOP: usize = 21; pub const TO_STOP: usize = 22; pub const ERR: usize = 23;
    pub const CLOCK: usize = 24; pub const FUEL: usize = 25; pub const HEAT: usize = 26; pub const GRADE: usize = 27; pub const LIVE: usize = 28; pub const EMERGENCY: usize = 29; pub const ENGINES: usize = 30; pub const WHEEL: usize = 31;
    pub const LATE: usize = 32; pub const ALLOWED: usize = 33; pub const CAB: usize = 34; pub const WIPER: usize = 35; pub const PARK: usize = 36; pub const TURNED: usize = 37; pub const ROLL: usize = 38; pub const RUN: usize = 39; pub const N: usize = 40;
}

const EMPTY: f32 = 88_000.0;                        // (84.4 to 89 t published)
const TURNING: f32 = 1.08;
const FIRST: f32 = 75_000.0;                        // gives the published 0.74 m/s2 at 92 t
const WATTS: f32 = 660_000.0;                       // at the rail, of 2 x 390 kW
const DRAG: [f32; 3] = [1500.0, 40.0, 6.0];
const SERVICE: f32 = 0.95; const URGENT: f32 = 1.0; const TRACK_BRAKE: f32 = 0.33;     // m/s2 (mine)
const PER_BAR: f32 = 106_000.0 * TURNING / 3.8;    // both cars' discs: 1 m/s2 at 106 t takes 3.8 bar (mine)
const RETARDER: f32 = 520_000.0;                    // W, both gearboxes (mine)
const PARKING: f32 = 94_000.0;                      // 47 kN a car, painted on 001
/// the tops of the six gears (km/h), by ZF's EcoWorld ratios, sixth at 120
pub const TOP: [f32; 6] = [20.0, 32.9, 45.7, 67.2, 100.3, 120.0];
const PASSENGER: f32 = 70.0;
/// its middle of weight over the rails (m), what its springs' lean leaves of it, how long it takes to go over (s); how hard it may meet the buffers (m/s) (mine)
const TALL: f32 = 1.75; const LEAN: f32 = 0.9; const TIPS: f32 = 0.35; const BUFFERED: f32 = 2.8;
/// from the joint to its foremost axle and to its nose (m)
const FRONT: f64 = 18.1; const NOSE: f64 = 22.1;

fn toward(x: &mut f32, to: f32, by: f32) { *x += (to - *x).clamp(-by, by); }
fn lag(x: &mut f32, to: f32, per_s: f32) { *x += (to - *x) * (per_s * DT).min(1.0); }

/// the line: its height, bend and limit every `step` metres from `s0`, and its stops
#[derive(Default)]
pub struct Line { pub s0: f32, step: f32, grade: Vec<f32>, bend: Vec<f32>, limit: Vec<f32>, /** the next lower or higher limit's cell, going up and going down the line */ next: [Vec<u32>; 2], pub stops: Vec<f32>, pub due: Vec<f32>,
    /** between the rails' middles (m) */ pub gauge: f32, /** stretches with no rails, from and to */ pub gaps: Vec<[f32; 2]>, /** a buffer stop at its start, at its end */ pub buffers: [bool; 2] }
impl Line {
    /// `z` the rails' heights (smoothed over 100 m here), `bend` 1/m, `limit` km/h
    pub fn new(s0: f32, step: f32, z: &[f32], bend: &[f32], limit: &[f32], stops: &[f32], due: &[f32]) -> Line {
        let n = z.len(); let w = (50.0 / step).max(1.0) as usize;
        let grade = (0..n).map(|i| { let (a, b) = (i.saturating_sub(w), (i + w).min(n - 1)); (z[b] - z[a]) / ((b - a).max(1) as f32 * step) }).collect();
        let mut up = vec![n as u32; n]; let mut down = vec![u32::MAX; n];
        for i in (0..n.saturating_sub(1)).rev() { up[i] = if limit[i + 1] != limit[i] { i as u32 + 1 } else { up[i + 1] }; }
        for i in 1..n { down[i] = if limit[i - 1] != limit[i] { i as u32 - 1 } else { down[i - 1] }; }
        Line { s0, step, grade, bend: bend.to_vec(), limit: limit.to_vec(), next: [up, down], stops: stops.to_vec(), due: due.to_vec(), gauge: 1.435, gaps: vec![], buffers: [true; 2] }
    }
    /// how hard a bend may push it before it goes over (m/s2)
    pub fn tips(&self) -> f32 { G * 0.5 * self.gauge / TALL * LEAN }
    /// the timetable from a cab: up the line (0) or down it
    pub fn plan(&mut self, cab: u32, start: f32, pace: f32, stand: f32) { let n = self.stops.len(); self.due = vec![0.0; n]; let mut t = start; for i in 0..n { let k = if cab == 0 { i } else { n - 1 - i }; if i > 0 { let j = if cab == 0 { k - 1 } else { k + 1 }; t += (self.stops[k] - self.stops[j]).abs() / pace + stand; } self.due[k] = (t / 10.0).round() * 10.0; } }
    fn cell(&self, s: f64) -> usize { (((s as f32 - self.s0) / self.step).max(0.0) as usize).min(self.grade.len().saturating_sub(1)) }
    /// where its rails begin and end
    pub fn end(&self) -> [f64; 2] { [self.s0 as f64, self.s0 as f64 + self.step as f64 * self.grade.len().saturating_sub(1) as f64] }
}

pub struct Drive {
    pub line: Line,
    /// where its joint is along the line (m), its speed along it (m/s, minus: down the line)
    pub s: f64, pub v: f32, pub(crate) a: f32,
    /// the cab it is driven from: 0 the green end, which leads up the line; 1 the red
    pub cab: u32,
    pub c: [f32; ctl::N], pub(crate) was: [f32; ctl::N],
    pub help: u32, /** 0 dry, 1 wet, 2 greasy */ pub rail: u32, pub people: f32,
    pub engine: [f32; 2], pub crank: [f32; 2], pub(crate) stopped: bool, pub(crate) rpm: [f32; 2], pub(crate) gear: u32, pub(crate) dip: f32, pub pull: f32, pub(crate) force: f32,
    pub main: f32, pub(crate) pumping: bool, pub(crate) pipe: f32, pub(crate) ask: f32, pub(crate) cyl: [f32; 2], pub(crate) ret: f32, pub(crate) brake: f32, pub(crate) park_on: bool, pub(crate) park: f32, pub(crate) holding: bool, pub(crate) mag: bool,
    pub(crate) wheel: f32, pub(crate) slip: bool, pub(crate) slide: bool,
    /** 0 shut and locked, 1 released, 2 closing */ pub(crate) door: [u32; 2], pub(crate) open: [f32; 2], pub(crate) shut_t: f32, pub doors: Doors,
    pub(crate) alert: f32, pub(crate) warn: u32, pub(crate) tripped: bool, pub(crate) guard: bool,
    pub clock: f32, pub(crate) fuel: f32, pub(crate) heat: f32, pub(crate) next: usize, pub(crate) err: f32, pub(crate) late: f32, pub(crate) stood: f32, pub(crate) wipe: f32, pub(crate) turned: f64, pub(crate) ran: f32, pub(crate) dwell: f32, pub(crate) served: bool, pub(crate) allowed: f32, pub(crate) wanted: f32,
    /** off the rails, and how (`off`); how long a bend has pushed too hard (s); its hardest knock not yet heard (m/s) */ pub off: u32, pub(crate) tip: f32, pub jolt: f32,
    pub events: u32, pub out: [f32; out::N],
}
impl Default for Drive { fn default() -> Self { Self::new() } }
impl Drive {
    pub fn new() -> Drive {
        let mut c = [0.0; ctl::N]; c[ctl::POWER] = -1.0; c[ctl::SALOON] = 1.0; c[ctl::DIM] = 0.8;
        Drive { line: Line::default(), s: 0.0, v: 0.0, a: 0.0, cab: 0, c, was: c, help: help::VIGIL | help::GRIP | help::GUARD, rail: 0, people: 60.0, engine: [0.0; 2], crank: [0.0; 2], stopped: true, rpm: [0.0; 2], gear: 1, dip: 0.0, pull: 0.0, force: 0.0,
            main: 8.2, pumping: false, pipe: 5.0, ask: 0.0, cyl: [2.0; 2], ret: 0.0, brake: 0.0, park_on: true, park: 1.0, holding: true, mag: false, wheel: 0.0, slip: false, slide: false, door: [0; 2], open: [0.0; 2], shut_t: 0.0, doors: Doors::default(),
            alert: 0.0, warn: 0, tripped: false, guard: false, clock: 7.5 * 3600.0, fuel: 0.86, heat: 42.0, next: 0, err: f32::NAN, late: 0.0, stood: 0.0, wipe: 0.0, turned: 0.0, ran: 0.0, dwell: 0.0, served: false, allowed: 120.0, wanted: 0.0, off: 0, tip: 0.0, jolt: 0.0, events: 0, out: [0.0; out::N] }
    }
    /// stood at a place, from a cab, with the next stop ahead of it
    pub fn stand(&mut self, s: f64, cab: u32) { self.s = s; self.v = 0.0; self.wheel = 0.0; self.cab = cab; self.off = 0; self.tip = 0.0; self.jolt = 0.0; self.err = f32::NAN; self.served = false; self.door = [0; 2]; self.open = [0.0; 2]; self.doors.shut_all(); self.aim(5.0); }
    /// already going, as a train taken over on the way is (m/s, up its line)
    pub fn roll(&mut self, v: f64) { self.v = v as _; self.wheel = v as _; }
    /// all made ready to go: desk on, engines running, air up, parking brake off
    pub fn ready(&mut self) { self.c[ctl::DESK] = 1.0; self.engine = [1.0; 2]; self.crank = [0.0; 2]; self.stopped = false; self.rpm = [700.0; 2]; self.main = 9.6; self.heat = 78.0; self.park_on = false; self.park = 0.0; self.c[ctl::REVERSER] = 1.0; self.c[ctl::HEAD] = 1.0; }
    fn way(&self) -> f32 { if self.cab == 0 { 1.0 } else { -1.0 } }
    pub(crate) fn aim(&mut self, past: f32) {
        let w = self.way(); let s = self.s as f32;
        let mut best = usize::MAX; let mut d = f32::MAX;
        for (k, &p) in self.line.stops.iter().enumerate() { let q = (p - s) * w; if q > past && q < d { d = q; best = k; } }
        self.next = best;
    }
    pub fn mass(&self) -> f32 { EMPTY + self.people * PASSENGER }
    /// why it takes no power (0: it does)
    pub fn lock(&self) -> u32 {
        if self.off != 0 { 10 } else if self.c[ctl::DESK] < 0.5 { 1 } else if self.engine[0] + self.engine[1] < 0.5 { 2 } else if self.tripped { 3 } else if self.c[ctl::EMERGENCY] > 0.5 || self.c[ctl::VALVE] > 0.93 { 4 } else if self.door != [0; 2] || self.doors.cab_open() { 5 }
        else if self.park > 0.05 || self.park_on { 6 } else if self.c[ctl::REVERSER].abs() < 0.5 { 7 } else if self.pipe < 4.4 { 8 } else if self.main < 5.5 { 9 } else { 0 }
    }
    /// a hand on a door of a car (doors.rs); what it did
    pub fn press(&mut self, car: usize, door: usize) -> u32 { self.doors.press(car, door, self.door, self.cab, self.v.abs(), &mut self.events) }
    /// the engines stopped if they run or are starting, else started; the lever let go, so that nothing starts them again by itself. Whether they are to run now
    pub fn ignition(&mut self) -> bool {
        self.help &= !help::DRIVER;
        if self.engine != [0.0; 2] || self.crank != [0.0; 2] { self.engine = [0.0; 2]; self.crank = [0.0; 2]; self.stopped = true; self.c[ctl::POWER] = self.c[ctl::POWER].min(0.0); return false; }
        if self.help & help::READY != 0 { self.c[ctl::DESK] = 1.0; }
        if self.c[ctl::DESK] < 0.5 || self.fuel <= 0.0 { return false; }
        self.crank = [1.4, 2.9]; self.stopped = false; true
    }
    /// It ran into a vehicle of `kg` that it met at `met` m/s. Kobina, 30 Dec 2026: "yes, heavy lorries only": a lorry or a bus (HEAVY) at more than a crawl takes its first
    /// wheels off the rails; a car, a trotro or an okada is thrown aside and costs it the speed that takes. True: it is off
    pub fn throws(kg: f32, met: f32) -> bool { kg >= HEAVY && met >= CRAWL }
    pub fn struck(&mut self, kg: f32, met: f32) -> bool {
        if self.off != 0 || !(kg > 0.0 && met > 0.0) { return false; } let share = kg / (kg + self.mass()) * met.min(self.v.abs()); self.v -= share * self.v.signum(); self.jolt = self.jolt.max(met * (kg / 9000.0).min(1.0)); self.events |= event::BUMP;
        if !Drive::throws(kg, met) { return false; } self.derail(off::STRUCK); true
    }
    /// off the rails from now on: where it goes is not the line's any more (accra-phys wreck.rs), and its hoses are torn
    pub fn derail(&mut self, how: u32) { if self.off != 0 { return; } self.off = how; self.events |= event::OFF; self.help &= !help::DRIVER; self.pull = 0.0; self.holding = false; }
    /// what the wreck does, from whoever moves it: how fast it still goes (m/s), its hardest knock since last told (m/s), how far over it lies (rad). Its engines stall
    pub fn thrown(&mut self, v: f32, jolt: f32, over: f32) { if self.off == 0 { return; } self.v = v * self.v.signum(); self.jolt = self.jolt.max(jolt); if jolt > 4.0 || over > 0.7 { self.engine = [0.0; 2]; self.crank = [0.0; 2]; self.stopped = true; } }
    /// lifted back on, where its rails are whole
    pub fn rerail(&mut self) {
        let [a, b] = self.line.end(); let room = NOSE + 3.0; let mut s = self.s.clamp(a + room, (b - room).max(a + room));
        for g in &self.line.gaps { let (x, y) = (g[0] as f64 - room, g[1] as f64 + room); if s > x && s < y { s = if (s - x < y - s && x > a + room) || y > b - room { x } else { y }; } }
        let run = self.engine; self.stand(s, self.cab); self.engine = run; self.c[ctl::POWER] = -1.0; self.c[ctl::EMERGENCY] = 0.0; self.tripped = false; self.pipe = 5.0; self.main = self.main.max(8.6); self.holding = true;
    }
    /// what of its line takes it off at this speed along it, looking `ahead` m on: how, and how far from here
    fn hazard(&self, v: f64) -> Option<(u32, f64)> {
        if self.line.grade.is_empty() || v == 0.0 { return None; } let w = v.signum(); let wheel = self.s + w * FRONT; let e = self.line.end(); let k = (v > 0.0) as usize; let to_end = (e[k] - wheel) * w;
        let mut best = (off::END, to_end); if self.line.buffers[k] { best = (off::BUFFERS, (e[k] - self.s) * w - NOSE); }
        for g in &self.line.gaps { let near = if w > 0.0 { g[0] } else { g[1] } as f64; let far = if w > 0.0 { g[1] } else { g[0] } as f64; if (far - (self.s - w * FRONT)) * w > 0.0 && (near - wheel) * w < best.1 { best = (off::GAP, (near - wheel) * w); } }
        Some(best)
    }
    fn hit(&self, k: usize) -> bool { self.c[k] > 0.5 && self.was[k] <= 0.5 }

    pub fn step(&mut self) {
        use ctl::*;
        let dt = DT; let w = self.way(); let mut v = self.v * w; let speed = v.abs(); let kmh = speed * 3.6;
        self.clock += dt;
        let live = self.c[DESK] > 0.5;
        let m = self.mass(); let mt = m + (TURNING - 1.0) * EMPTY;
        // ------ the line under it
        let i = self.line.cell(self.s); let n = self.line.grade.len();
        let (grade, bend, limit) = if n > 0 { (self.line.grade[i] * w, self.line.bend[i].abs(), self.line.limit[i]) } else { (0.0, 0.0, 120.0) };
        let j = if n > 0 { self.line.next[self.cab as usize & 1][i] as usize } else { n };
        let (next_limit, to_limit) = if j < n { (self.line.limit[j], ((self.line.s0 + (j as f32 + self.cab as f32) * self.line.step - self.s as f32) * w).max(0.0)) } else { (limit, 1e5) };
        let to_stop = if self.next < self.line.stops.len() { (self.line.stops[self.next] - self.s as f32) * w } else { 1e5 };
        // ------ how fast it may go here to be down to the next limit and to stand at the next stop (the same curve cues the driver, guards and drives)
        let curve = |to: f32, d: f32| { let b = 0.62f32; let k = b * 1.4; (k * k + to * to + 2.0 * b * d.max(0.0)).sqrt() - k };
        let mut allowed = limit / 3.6;
        if next_limit < limit { allowed = allowed.min(curve(next_limit / 3.6, to_limit)); }
        // (and to stand before its rails end)
        let hazard = self.hazard(if self.v != 0.0 { self.v as f64 } else { (w * if self.c[REVERSER] < 0.0 { -1.0 } else { 1.0 }) as f64 });
        if let Some((_, d)) = hazard { allowed = allowed.min(curve(0.0, d as f32 - 2.0)); }
        self.allowed = allowed.min(curve(0.0, to_stop.max(0.0)));
        // ------ the automatic driver moves the same levers
        if self.help & help::DRIVER != 0 && live && self.off == 0 { self.drive_itself(v, allowed, to_stop, m, mt, grade); }
        if self.help & help::READY != 0 && self.help & help::DRIVER == 0 && self.c[POWER] > 0.04 && speed < 0.3 { self.make_ready(); }
        // ------ the engines
        if self.hit(START) && live && self.engine != [1.0; 2] { self.crank = [1.4, 2.9]; self.stopped = false; }
        if self.hit(STOP) { self.engine = [0.0; 2]; self.crank = [0.0; 2]; self.stopped = true; }
        for e in 0..2 { if self.crank[e] > 0.0 { self.crank[e] -= dt; if self.crank[e] <= 0.0 && self.fuel > 0.0 { self.engine[e] = 1.0; self.events |= event::ENGINE; } } }
        let running = self.engine[0] + self.engine[1];
        // ------ the doors: released by the driver, opened by people, shut by the driver
        for side in 0..2 { if self.hit(if side == 0 { DOOR_L } else { DOOR_R }) && live && kmh < 3.0 && self.main > 4.0 { if self.door[side] != 1 { self.events |= event::DOORS_OPEN; } self.door[side] = 1; self.shut_t = 0.0; self.doors.all(side, self.cab, self.help & help::BUTTONS == 0); } }
        if self.hit(DOOR_SHUT) || kmh > 5.0 { for d in &mut self.door { if *d == 1 { *d = 2; self.shut_t = 0.0; } } }
        self.shut_t += dt;
        for side in 0..2 { if self.door[side] == 2 { self.doors.all(side, self.cab, false); } }
        if speed > 0.3 || self.help & help::DRIVER != 0 { self.doors.shut_cabs(); }
        let closing = self.door[0] == 2 || self.door[1] == 2; let quick = (self.clock * 3.0).fract() < 0.5;
        self.doors.step(dt, self.door, self.shut_t < if closing { 1.2 } else { 0.8 }, self.cab, quick, &mut self.events);
        for side in 0..2 { self.open[side] = self.doors.widest(side, self.cab); if self.door[side] == 2 && self.open[side] <= 0.0 && self.shut_t > 1.2 { self.door[side] = 0; self.main -= 0.03; self.events |= event::DOORS_SHUT; } }
        // ------ the vigilance: every 30 s a lamp, 2.5 s on the buzzer, 2.5 s more the brake
        let ack = self.hit(VIGIL) || self.hit(PEDAL) || self.help & (help::VIGIL | help::DRIVER) != 0;
        if ack || speed < 0.3 || !live { self.alert = 0.0; self.warn = 0; }
        else { self.alert += dt; let k = if self.alert > 35.0 { 3 } else if self.alert > 32.5 { 2 } else if self.alert > 30.0 { 1 } else { 0 }; if k == 2 && self.warn == 1 { self.events |= event::BUZZER; } self.warn = k; if k == 3 { self.tripped = true; } }
        if self.tripped && speed < 0.05 && self.c[POWER] < -0.9 && (self.hit(VIGIL) || self.hit(PEDAL)) { self.tripped = false; }
        // ------ the guard against speeding: full service from 10 km/h over until it is back under
        if self.help & help::GUARD != 0 && live { if kmh > allowed * 3.6 + 10.0 { self.guard = true; } else if kmh < allowed * 3.6 { self.guard = false; } } else { self.guard = false; }
        // ------ the levers
        let dead = |x: f32| if x.abs() < 0.04 { 0.0 } else { x };
        let lever = dead(self.c[POWER]); let mut want = lever.max(0.0); let mut ep = (-lever).max(0.0);
        if self.c[HOLD] > 2.0 && lever > 0.0 { let e = self.c[HOLD] / 3.6 - v; want = want.min((e * 0.45 + 0.12 + grade * 12.0).clamp(0.0, 1.0)); ep = ep.max(((-e - 0.4) * 0.35 - grade.max(0.0) * 10.0).clamp(0.0, 0.7)); }
        if self.guard { want = 0.0; ep = 1.0; }
        let urgent = self.c[EMERGENCY] > 0.5 || self.tripped || self.c[VALVE] > 0.93 || self.off != 0;
        if urgent && self.pipe > 4.0 && !self.stopped_vent() { self.events |= event::VENT; }
        // ------ the air: the reservoir pumped by the engines, the brake pipe let down by the valve
        if self.main < 8.5 { self.pumping = true; } else if self.main > 10.0 { self.pumping = false; }
        if self.pumping { self.main += 0.055 * running * dt; }
        if self.c[HORN_HI] + self.c[HORN_LO] > 0.5 { self.main -= 0.035 * dt; }
        self.main -= 0.0008 * dt; self.main = self.main.max(0.0);
        let p0 = self.pipe; let to = if urgent { 0.0 } else { (5.0 - if self.c[VALVE] > 0.05 { 0.4 + 1.1 * ((self.c[VALVE] - 0.05) / 0.8).min(1.0) } else { 0.0 }).min(self.main) };
        toward(&mut self.pipe, to, dt * if urgent { 4.5 } else if to < p0 { 0.55 } else { 0.7 });
        self.main -= (self.pipe - p0).max(0.0) * 0.12;
        let air = ((5.0 - self.pipe - 0.2) / 1.3).clamp(0.0, 1.0);
        // ------ what the brakes are asked for, then who does it: the gearboxes above 30 km/h, the discs the rest
        let ask = if urgent { URGENT } else { SERVICE * ep.max(air) };
        lag(&mut self.ask, ask, 4.0);
        let need = self.ask * mt;
        let turn = ((kmh - 20.0) / 10.0).clamp(0.0, 1.0) * if urgent { 0.0 } else { 1.0 };
        let r = (need * 0.85).min(RETARDER / speed.max(4.0)) * turn; lag(&mut self.ret, r, 1.6);
        let mut bar = ((need - self.ret).max(0.0) / PER_BAR).min(self.main);
        // (below 3 km/h it holds itself, and lets go once the engines pull more than the hill)
        let locked = self.lock(); let hill = m * G * grade;
        if self.holding { if want > 0.0 && locked == 0 && self.pull * FIRST * 0.5 * running > hill.max(0.0) * 1.02 + 1500.0 { self.holding = false; } } else if speed < 0.83 && want <= 0.0 { self.holding = true; }
        if self.holding { bar = bar.max(2.2 + (hill.abs() / PER_BAR)).min(self.main); }
        for k in 0..2 { let was = self.cyl[k]; toward(&mut self.cyl[k], bar, dt * if bar > was { 1.9 } else { 1.25 } * (1.0 - 0.07 * k as f32)); self.main -= (self.cyl[k] - was).max(0.0) * 0.025; }
        if self.hit(PARK_ON) { self.park_on = true; } if self.hit(PARK_OFF) && self.main > 5.0 { self.park_on = false; }
        toward(&mut self.park, if self.park_on { 1.0 } else { 0.0 }, dt / 1.5);
        self.mag = (urgent || self.c[MAG] > 0.5) && kmh > if urgent { 20.0 } else { 0.4 } && live;
        // ------ the pull: built over 3 s, cut for a moment at a change of gear
        let g0 = self.gear; let load = self.pull;
        while self.gear < 6 && kmh > TOP[self.gear as usize - 1] * (0.80 + 0.17 * load) { self.gear += 1; }
        while self.gear > 1 && kmh < TOP[self.gear as usize - 2] * (0.80 + 0.17 * load) - 3.0 { self.gear -= 1; }
        if self.gear != g0 && (load > 0.02 || self.ret > 100.0) { self.dip = 0.55; self.events |= event::GEAR; }
        self.dip = (self.dip - dt).max(0.0);
        let to = if locked != 0 { 0.0 } else { want }; toward(&mut self.pull, to, dt * if to > load { 0.34 } else { 1.8 });
        if want > 0.0 && locked != 0 && self.stood > 0.5 { self.events |= event::LOCKED; }
        let governed = ((121.0 - kmh) / 2.0).clamp(0.0, 1.0);
        let mut f = self.pull * FIRST.min(WATTS / speed.max(1.0)) * 0.5 * running * if self.dip > 0.0 { 0.22 } else { 1.0 } * governed;
        // ------ the grip: four of six axles pull, all brake. (Curtius and Kniffler's curve, less in the wet, and on a greasy rail)
        let mut mu = (7.5 / (44.0 + kmh) + 0.161) * [1.0, 0.5, 0.2][self.rail.min(2) as usize];
        if self.c[SAND] > 0.5 && self.main > 4.0 { mu = mu.max(0.2); self.main -= 0.01 * dt; }
        let cap = mu * m * 0.667 * G;
        if self.help & (help::GRIP | help::DRIVER) != 0 { let q = f > cap * 0.9; f = f.min(cap * 0.9); self.slip = q; self.wheel = v; }
        else {
            if f > cap || (self.slip && f > cap * 0.55) { if !self.slip { self.events |= event::SLIP; } self.slip = true; self.wheel += (f - cap * 0.55) / 7000.0 * dt; self.wheel = self.wheel.min(v + 9.0); f = cap * 0.55; }
            else { let mut q = self.wheel; lag(&mut q, v, 3.0); self.wheel = q; if (self.wheel - v).abs() < 0.3 { self.slip = false; self.wheel = v; } }
        }
        let cap_b = mu * m * G;
        let mut b = (self.cyl[0] + self.cyl[1]) * 0.5 * PER_BAR + self.ret + self.park * PARKING;
        self.slide = b > cap_b && speed > 1.0; if self.slide { b = cap_b * if self.help & help::GRIP != 0 { 0.95 } else { 0.6 }; if self.help & help::GRIP == 0 { self.wheel = v * 0.4; } }
        if self.mag { b += TRACK_BRAKE * mt; }
        // ------ the forces along the track: what pushes it, then what only ever holds it back
        let dir = self.c[REVERSER].signum() * if self.c[REVERSER].abs() < 0.5 { 0.0 } else { 1.0 };
        let push = f * dir - hill;
        let drag = DRAG[0] + DRAG[1] * speed + DRAG[2] * speed * speed + m * G * 0.65 * bend / (1.0 - 55.0 * bend).max(0.3);
        let hold = b + drag; let v0 = v;
        v += push / mt * dt;
        let most = hold / mt * dt; v = if v.abs() <= most { 0.0 } else { v - v.signum() * most };
        lag(&mut self.a, (v - v0) / dt, 18.0);
        self.force = f; lag(&mut self.brake, if speed > 0.05 { b } else { 0.0 }, 8.0);
        if self.off != 0 { self.a = 0.0; self.wheel *= 1.0 - 0.8 * dt; self.brake = 0.0; self.force = 0.0; }
        else {
            // ------ what takes it off the rails: a bend too fast, a gap, the end of them. (Buffers hold it at a walk)
            let push = v * v * bend; self.tip = if push > self.line.tips() { self.tip + dt } else { (self.tip - dt).max(0.0) };
            if self.tip > TIPS { self.derail(off::BEND); }
            else if let Some((how, d)) = self.hazard((v * w) as f64) { if d <= 0.0 { if how == off::BUFFERS && v.abs() <= BUFFERED { if v.abs() > 0.1 { self.events |= event::BUMP; self.jolt = self.jolt.max(v.abs() * 0.5); } v = 0.0; } else { self.derail(how); } } }
            self.v = v * w; self.s += (self.v * dt) as f64;
        } self.turned += (self.wheel * w * dt) as f64; self.ran += v.abs() * dt;
        // ------ stood at a stop: how far from the mark, how late
        if v == 0.0 { self.stood += dt; } else { self.stood = 0.0; }
        if self.door != [0; 2] && !self.served && to_stop.abs() < 40.0 && self.next < self.line.stops.len() { self.served = true; self.err = to_stop; self.late = self.clock - self.line.due.get(self.next).copied().unwrap_or(self.clock); self.events |= event::STOOD; }
        if self.served && v > 0.5 { self.served = false; self.aim(5.0); } else if to_stop < -60.0 { self.aim(5.0); }
        // ------ the engines' own turning, heat and fuel
        let geared = (1800.0 * kmh / TOP[self.gear as usize - 1]).min(1950.0);
        for e in 0..2 { let k = e as f32; let to = if self.engine[e] < 0.5 { if self.crank[e] > 0.0 && self.crank[e] < 1.0 { 190.0 } else { 0.0 } } else if self.gear == 1 && self.pull > 0.02 { geared.max(700.0 + 750.0 * self.pull) } else if self.pull > 0.02 || self.ret > 500.0 { geared.max(750.0) } else { 700.0 } + if self.pumping && self.engine[e] > 0.5 && self.pull < 0.02 { 60.0 } else { 0.0 };
            let r = self.rpm[e]; lag(&mut self.rpm[e], to * (1.0 - 0.004 * k), if to > r { 2.6 } else { 3.4 }); }
        let kw = self.force * speed / 0.85 / 1000.0 + 18.0 * running; self.fuel = (self.fuel - kw * 0.205 / 0.84 / 3600.0 * dt / 1560.0).max(0.0);
        lag(&mut self.heat, if running > 0.0 { 80.0 + 12.0 * (kw / 780.0) + self.ret * speed / RETARDER * 8.0 } else { 32.0 }, 0.012);
        if self.c[WIPER] > 0.5 || (self.wipe > 0.0) || self.c[WASH] > 0.5 { self.wipe += dt / if self.c[WIPER] > 1.5 { 1.1 } else { 2.0 }; if self.wipe >= 1.0 { self.wipe = 0.0; } }
        self.was = self.c;
        self.write(live, limit, next_limit, to_limit, to_stop, grade, locked, running);
    }
    /// whatever keeps it from pulling, put right one thing at a time as a driver would (what takes its time still does: starters, air, doors)
    fn make_ready(&mut self) {
        use ctl::*;
        if self.c[HEAD] < 0.5 { self.c[HEAD] = 1.0; } self.c[VALVE] = 0.0;
        match self.lock() {
            10 => {} 1 => self.c[DESK] = 1.0, 2 => if self.crank == [0.0; 2] { self.crank = [1.4, 2.9]; self.stopped = false; }, 3 => self.tripped = false, 4 => self.c[EMERGENCY] = 0.0,
            5 => { for d in &mut self.door { if *d == 1 { *d = 2; self.shut_t = 0.0; } } self.doors.shut_cabs(); }
            6 => if self.main > 5.0 { self.park_on = false; }, 7 => self.c[REVERSER] = 1.0, _ => {}
        }
    }
    /// driven from its other end from now on, where it stands; not while it moves
    pub fn change_ends(&mut self) -> bool { if self.v != 0.0 { return false; } let s = self.s; self.stand(s, 1 - (self.cab & 1)); self.c[ctl::POWER] = -1.0; self.c[ctl::REVERSER] = 1.0; true }
    /// what to do next, in words
    pub fn hint(&self) -> String {
        let (v, lever, lock) = (self.v.abs(), self.c[ctl::POWER], self.lock().min(9) as usize); let ready = self.help & help::READY != 0; let near = self.out[out::TO_STOP];
        let last = !self.line.stops.is_empty() && self.next >= self.line.stops.len();
        let fix = ["", "Turn the desk's switch on", "Start the engines: the green button", "Vigilance brake: lever full back (↓), then Q", "Emergency brake: Backspace lets it go", "Doors: 2 shuts them", "Parking brake: press its off button", "Direction: press R for forward", "Air is filling the brake pipe: wait", "Air is low: let the engines pump it up"];
        let doing = ["", "Desk on…", "Starting the engines…", "Letting the brake go…", "Letting the brake go…", "Shutting the doors…", "Parking brake off…", "Direction forward…", "Filling the brake pipe…", "Pumping up the air…"];
        if self.off != 0 { return format!("{}. N puts it back on the rails", ["", "Off the rails: too fast for the bend", "Off the rails: they end here", "Through the buffers and off the rails", "Off the rails: a piece of them is missing", "Off the rails"][self.off.min(5) as usize]); }
        if self.help & help::DRIVER != 0 { return "It drives itself. ↑ or ↓ takes over".into(); }
        if v < 0.1 {
            if self.stopped && self.engine == [0.0; 2] && lever <= 0.04 && self.c[ctl::DESK] > 0.5 { return if ready { "Engines stopped. I starts them, or hold ↑" } else { "Engines stopped. I starts them" }.into(); }
            if lock != 0 && lever > 0.04 { return if ready { doing } else { fix }[lock].into(); }
            if lever > 0.04 { return "Brakes coming off…".into(); }
            if lock != 0 && !ready { return fix[lock].into(); }
            let back = self.c[ctl::REVERSER] < 0.0;
            if last && !back { return "The end of the line. Hold ↓ to go back, or T to drive from the other end".into(); }
            let at = self.line.stops.iter().any(|p| (p - self.s as f32).abs() < 40.0); let go = if back { "Hold ↓ to go backwards, ↑ to go forward" } else { "Hold ↑ to go, ↓ to go backwards" };
            return if at { format!("{go}. 3 opens the doors, 2 shuts them") } else { go.into() };
        }
        if self.tripped { return "Vigilance brake. When it stands: lever full back (↓), then Q".into(); }
        if self.warn > 0 { return "Press Q: are you awake?".into(); }
        if self.c[ctl::REVERSER] < 0.0 { return if lever > 0.04 { "Going backwards. ↑ stops it".into() } else { String::new() }; }
        if self.bend_push() > 0.7 { return "Far too fast for this bend: it will go over".into(); }
        if v > self.allowed + 1.0 && lever > -0.04 { return if near < 1500.0 && near > 0.0 { format!("Hold ↓: the stop is {near:.0} m ahead") } else { "Hold ↓: too fast for what is ahead".into() }; }
        if lever > 0.04 && v > self.allowed - 2.0 { return "Near the limit: ease back with ↓".into(); }
        if near < 60.0 && near > 0.0 && lever < -0.04 { return format!("{near:.0} m to the mark"); }
        String::new()
    }
    /// how near the bend it is in is to tipping it (1: it goes)
    pub fn bend_push(&self) -> f32 { if self.line.bend.is_empty() { return 0.0; } let v = self.v; v * v * self.line.bend[self.line.cell(self.s)].abs() / self.line.tips() }
    fn stopped_vent(&self) -> bool { self.out[out::EMERGENCY] > 0.5 }

    /// the automatic driver: up to the line's speed, down along the braking curve, doors at the stops. It moves the lever as fast as an arm does
    fn drive_itself(&mut self, v: f32, allowed: f32, to_stop: f32, m: f32, mt: f32, grade: f32) {
        use ctl::*;
        for k in [DOOR_L, DOOR_R, DOOR_SHUT, PARK_OFF, START] { self.c[k] = 0.0; }
        if self.engine != [1.0; 2] { if self.crank == [0.0; 2] { self.c[START] = 1.0; } self.wanted = -1.0; self.c[POWER] = -1.0; return; }
        if self.park_on { self.c[PARK_OFF] = 1.0; }
        if self.c[HEAD] < 0.5 { self.c[HEAD] = 1.0; }
        self.c[VALVE] = 0.0; self.c[HOLD] = 0.0; if v.abs() < 0.05 { self.c[REVERSER] = 1.0; }
        let there = to_stop < 1.2 && to_stop > -40.0;
        if there && v.abs() < 0.02 {
            self.dwell += DT; self.wanted = -0.6;
            if self.dwell > 1.0 && self.door == [0; 2] && !self.served { self.c[DOOR_R] = 1.0; }
            if self.dwell > 21.0 && self.door != [0; 2] { self.c[DOOR_SHUT] = if self.door[1] == 1 || self.door[0] == 1 { 1.0 } else { 0.0 }; }
            if self.dwell > 24.0 && self.door == [0; 2] && self.served { self.wanted = 0.7; }
        } else if self.served && self.door == [0; 2] {
            self.wanted = 0.7;                           // (leaving: the mark it stands at is not one to stop for)
        } else {
            self.dwell = 0.0;
            // what it must lose by the mark (the last metre at a walk), and what the hill and the air already take
            let stop = (to_stop - 0.45).max(0.05); let b = v * v / (2.0 * (stop - v * 0.25).max(0.12));
            let free = (DRAG[0] + DRAG[1] * v + DRAG[2] * v * v + m * G * grade) / mt;
            let over = v - allowed;
            self.wanted = if to_stop < 1e4 && b > if self.wanted < 0.0 { 0.42 } else { 0.6 } && v > 0.05 { -((b - free) / SERVICE).clamp(0.06, 1.0) } else if over > 0.4 { -((over * 0.5 - free) / SERVICE + 0.35).clamp(0.05, 0.9) } else if self.c[POWER] < -0.04 && over > -0.6 && v > 1.0 { 0.0 }
                else if to_stop < 12.0 && v < 1.6 { 0.16 } else { (-(over + 0.5) * 0.4).clamp(0.0, 0.9) };
        }
        if self.door != [0; 2] { self.wanted = -0.6; }
        let mut x = self.c[POWER]; toward(&mut x, self.wanted, DT * 1.6); self.c[POWER] = x;
    }

    #[allow(clippy::too_many_arguments)]
    fn write(&mut self, live: bool, limit: f32, next_limit: f32, to_limit: f32, to_stop: f32, grade: f32, lock: u32, running: f32) {
        let mut l = 0u32; let c = &self.c; let on = |b: bool, x: u32| if b { x } else { 0 };
        let closing = self.door[0] == 2 || self.door[1] == 2; let shut = self.door == [0; 2];
        let v = self.v * self.way(); let blink = self.clock.fract() < 0.5; let quick = (self.clock * 3.0).fract() < 0.5;
        l |= on(lock != 0, lamp::LOCK) | on(running < 2.0 || self.main < 6.0, lamp::FAULT) | on(shut || (closing && quick), lamp::DOORS) | on(to_stop > 0.0 && to_stop < 600.0 && !self.served, lamp::STOP) | on(self.warn == 1 || (self.warn >= 2 && quick) || (self.tripped && blink), lamp::VIGIL)
            | on(self.slip || self.slide, lamp::SLIP) | on(self.cyl[0] > 2.0 && self.holding, lamp::HOLDING) | on(v * c[ctl::REVERSER] < -0.1 && blink, lamp::DIRECTION) | on(c[ctl::HEAD] > 1.5, lamp::HIGH) | on(self.mag, lamp::MAG) | on(self.park > 0.05, lamp::PARK);
        if c[ctl::TEST] > 0.5 { l = 2047; } if !live { l = 0; }
        let o = &mut self.out;
        *o = [v.abs() * 3.6, self.a, self.rpm[0], self.rpm[1], self.gear as f32, self.force / 1000.0, self.brake / 1000.0, self.ret / 1000.0, self.cyl[0], self.cyl[1], self.pipe, self.main, self.open[0], self.open[1],
            if shut { 0.0 } else if closing { 2.0 } else { 1.0 }, l as f32, if self.tripped { 3.0 } else { self.warn as f32 }, lock as f32, limit, next_limit, to_limit, if self.next < self.line.stops.len() { self.next as f32 } else { -1.0 }, to_stop, self.err, self.clock, self.fuel, self.heat, grade * 1000.0,
            live as u32 as f32, (self.c[ctl::EMERGENCY] > 0.5 || self.tripped || self.c[ctl::VALVE] > 0.93) as u32 as f32, self.engine[0] + 2.0 * self.engine[1], self.wheel.abs() * 3.6, self.late, self.allowed * 3.6, self.cab as f32, self.wipe, self.park, self.turned as f32, v * 3.6, self.guard as u32 as f32];
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn flat(limit: f32) -> Line { let n = 1000; Line::new(-1000.0, 10.0, &vec![0.0; n], &vec![0.0; n], &vec![limit; n], &[], &[]) }
    fn ready(l: Line) -> Drive { let mut d = Drive::new(); d.line = l; d.stand(0.0, 0); d.ready(); d.help = help::VIGIL | help::GRIP; d.people = 57.0; for _ in 0..600 { d.step(); } assert_eq!(d.lock(), 0, "{:?}", d.out); d }
    fn run(d: &mut Drive, s: f32) { for _ in 0..(s * 120.0) as usize { d.step(); assert!(d.out.iter().enumerate().all(|(k, x)| x.is_finite() || k == out::ERR), "{:?}", d.out); } }
    /// the published start (0.74 m/s2 to 30 km/h at 92 t), and the times and stops the research worked out
    #[test]
    fn as_researched() {
        let mut d = ready(flat(120.0)); d.c[ctl::POWER] = 1.0; let mut want = vec![30.0, 60.0, 80.0, 100.0, 118.0]; let mut t = 0.0; let mut best = 0.0f32;
        while !want.is_empty() && t < 300.0 { d.step(); t += DT; best = best.max(d.a); if d.out[0] > want[0] { println!("{} km/h at {t:.1} s, {:.0} m, gear {}, {:.0} rpm", want.remove(0), d.s, d.gear, d.rpm[0]); } }
        println!("best {best:.2} m/s2"); assert!((best - 0.74).abs() < 0.05); assert!(want.is_empty());
        for (n, lo, hi) in [("service", 400.0, 500.0), ("emergency", 300.0, 380.0)] {
            let mut d = ready(flat(120.0)); d.c[ctl::POWER] = 0.0; d.holding = false; d.cyl = [0.0; 2]; d.v = 100.0 / 3.6; d.wheel = d.v; d.c[ctl::POWER] = 0.0; let s = d.s; for _ in 0..12 { d.step(); } if n == "service" { d.c[ctl::POWER] = -1.0; } else { d.c[ctl::EMERGENCY] = 1.0; }
            let mut k = 0; while d.v > 0.0 && k < 20000 { d.step(); k += 1; } let m = d.s - s; println!("{n} stop from 100: {m:.0} m, {:.1} s", k as f32 * DT); assert!(m > lo && m < hi, "{n} {m}");
        }
    }
    /// nothing moves it with the doors open, the parking brake on or the desk off; it holds on a hill and does not roll back when it starts
    #[test]
    fn locks_and_hills() {
        let mut d = Drive::new(); d.line = flat(120.0); d.stand(0.0, 0); d.c[ctl::POWER] = 1.0; run(&mut d, 10.0); assert!(d.s == 0.0 && d.lock() == 1);
        d.c[ctl::DESK] = 1.0; run(&mut d, 1.0); assert_eq!(d.lock(), 2); d.c[ctl::START] = 1.0; run(&mut d, 0.1); d.c[ctl::START] = 0.0; run(&mut d, 4.0); assert_eq!(d.lock(), 6); d.c[ctl::PARK_OFF] = 1.0; run(&mut d, 3.0); assert_eq!(d.lock(), 7);
        d.c[ctl::DOOR_L] = 1.0; run(&mut d, 5.0); assert!(d.lock() == 5 && d.out[out::DOOR_L] == 1.0 && d.s == 0.0); d.c[ctl::REVERSER] = 1.0; d.c[ctl::DOOR_SHUT] = 1.0; run(&mut d, 8.0); assert_eq!(d.lock(), 0); assert!(d.v > 0.5, "{}", d.v);
        for (cab, grade) in [(0, 0.03f32), (1, -0.03)] { let n = 1000; let z: Vec<f32> = (0..n).map(|k| k as f32 * 10.0 * grade).collect();
            let mut d = ready(Line::new(-5000.0, 10.0, &z, &vec![0.0; n], &vec![120.0; n], &[], &[])); d.cab = cab; run(&mut d, 60.0); assert!(d.s.abs() < 1e-6); let w = d.way(); d.c[ctl::POWER] = 0.9; let mut back = 0.0f64; for _ in 0..1800 { d.step(); back = back.min(d.s * w as f64); } println!("3% climb from cab {cab}: {:.1} km/h after 15 s, back {back:.3} m", d.out[0]); assert!(back > -0.02 && d.out[0] > 8.0); }
    }
    /// unanswered, the vigilance brakes it 35 s on; then it is let off standing, with the lever at full brake
    #[test]
    fn vigilance() {
        let mut d = ready(flat(120.0)); d.help = help::GRIP; d.c[ctl::POWER] = 0.5; run(&mut d, 3.0); let t = d.clock; while !d.tripped && d.clock - t < 60.0 { d.step(); } println!("tripped after {:.1} s", d.clock - t); assert!(d.tripped); run(&mut d, 40.0); assert_eq!(d.v, 0.0); assert_eq!(d.lock(), 3);
        d.c[ctl::POWER] = -1.0; d.c[ctl::PEDAL] = 1.0; run(&mut d, 0.1); d.c[ctl::PEDAL] = 0.0; run(&mut d, 12.0); assert_eq!(d.lock(), 0);
    }
    /// the engines stopped by hand stay stopped, moving or standing, till they are asked for; it rolls on without them
    #[test]
    fn engines_by_hand() {
        let mut d = ready(flat(120.0)); d.help |= help::READY; d.c[ctl::POWER] = 1.0; run(&mut d, 20.0); let v = d.v; assert!(v > 5.0); assert!(!d.ignition()); run(&mut d, 5.0); assert!(d.engine == [0.0; 2] && d.v > v * 0.8 && d.out[out::RPM] < 5.0);
        d.c[ctl::POWER] = -1.0; run(&mut d, 60.0); assert!(d.v == 0.0 && d.engine == [0.0; 2]); d.c[ctl::POWER] = 0.0; run(&mut d, 5.0); assert_eq!(d.engine, [0.0; 2]); println!("{}", d.hint());
        d.c[ctl::POWER] = 1.0; run(&mut d, 25.0); assert!(d.engine == [1.0; 2] && d.v > 0.5); assert!(!d.ignition()); assert!(d.ignition()); run(&mut d, 4.0); assert_eq!(d.engine, [1.0; 2]);
    }
    /// what takes it off, and what does not: a bend, the buffers, an end without any, a gap; and it is lifted back on where the rails are whole
    #[test]
    fn comes_off() {
        let bent = |r: f32| Line::new(-2000.0, 10.0, &[0.0; 401], &(0..401).map(|k| if k > 220 && k < 260 { 1.0 / r } else { 0.0 }).collect::<Vec<_>>(), &[120.0; 401], &[], &[]);
        for (r, kmh, how) in [(700.0, 118.0, 0), (190.0, 85.0, 0), (190.0, 105.0, off::BEND), (120.0, 85.0, off::BEND)] { let mut d = ready(bent(r)); d.v = kmh / 3.6; d.c[ctl::POWER] = 0.05; d.help = help::VIGIL | help::GRIP; run(&mut d, 14.0); println!("{r} m at {kmh}: {} (tips at {:.0} km/h)", d.off, (d.line.tips() * r).sqrt() * 3.6); assert_eq!(d.off, how); }
        for (buffers, v, how) in [([true; 2], 2.0, 0), ([true; 2], 9.0, off::BUFFERS), ([false; 2], 3.0, off::END)] { for w in [1.0f64, -1.0] {
            let mut d = ready(flat(120.0)); d.help = help::VIGIL; let e = d.line.end(); d.line.buffers = buffers; d.s = if w > 0.0 { e[1] - 30.0 } else { e[0] + 30.0 }; d.c[ctl::POWER] = 0.0; d.v = v * w as f32; d.holding = false; d.cyl = [0.0; 2]; run(&mut d, 12.0); assert_eq!(d.off, how); if how == 0 { assert!(d.v == 0.0 && d.jolt > 0.2); }
            if how != 0 { let s = d.s; d.thrown(3.0, 6.0, 0.2); run(&mut d, 1.0); assert!(d.s == s && d.lock() == 10 && d.engine == [0.0; 2] && d.pipe < 1.0); d.thrown(0.0, 0.0, 0.2); d.rerail(); assert!(d.off == 0 && d.s > e[0] + 24.0 && d.s < e[1] - 24.0); }
        } }
        let mut d = ready(flat(120.0)); d.line.gaps = vec![[100.0, 112.0]]; d.c[ctl::POWER] = 0.0; d.holding = false; d.cyl = [0.0; 2]; d.v = 4.0; d.s = 0.0; run(&mut d, 25.0); assert_eq!(d.off, off::GAP); assert!((d.s - (100.0 - FRONT)).abs() < 0.1); d.v = 0.0; d.rerail(); assert!(d.s < 78.0); d.help |= help::READY; d.c[ctl::REVERSER] = -1.0; d.c[ctl::POWER] = 0.4; run(&mut d, 20.0); assert!(d.off == 0 && d.v < -0.3, "{} {}", d.off, d.v);
    }
    /// Kobina: "heavy lorries only": a lorry or a bus takes it off, a car or a trotro costs it a little speed, and so does a lorry met at a crawl
    #[test]
    fn struck_by() {
        for (kg, v, how) in [(8000.0, 15.0f32, off::STRUCK), (11000.0, -15.0, off::STRUCK), (2400.0, 25.0, 0), (260.0, 25.0, 0), (8000.0, 2.0, 0)] {
            let mut d = ready(flat(120.0)); d.holding = false; d.v = v; let was = v; assert_eq!(d.struck(kg, v.abs()), how != 0); assert_eq!(d.off, how, "{kg} kg at {v}"); assert!(d.v.abs() < was.abs() && d.v.abs() > was.abs() * 0.85 && d.v * was > 0.0, "{} from {was}", d.v);
        }
    }
    /// a greasy rail slips under full power without the help, and does not with it
    #[test]
    fn grip() { for h in [0, help::GRIP] { let mut d = ready(flat(120.0)); d.help = help::VIGIL | h; d.rail = 2; d.c[ctl::POWER] = 1.0; let mut most = 0.0f32; for _ in 0..2400 { d.step(); most = most.max(d.wheel - d.v); } println!("greasy, help {h}: wheels {:.1} km/h faster, {:.0} km/h after 20 s", most * 3.6, d.out[0]); assert_eq!(most > 1.0, h == 0); } }
    /// the automatic driver keeps the limits, stops within a metre and a half of each mark, opens, shuts and goes on; both ways
    #[test]
    fn drives_itself() {
        let n = 600; let z: Vec<f32> = (0..n).map(|k| 6.0 * (k as f32 / 60.0).sin()).collect(); let limit: Vec<f32> = (0..n).map(|k| if (200..260).contains(&k) { 40.0 } else { 100.0 }).collect();
        for cab in [0u32, 1] { let mut d = ready(Line::new(0.0, 10.0, &z, &vec![0.0; n], &limit, &[600.0, 1500.0, 3300.0, 5200.0], &[0.0; 4])); d.stand(if cab == 0 { 100.0 } else { 5800.0 }, cab); d.help = help::DRIVER;
            let mut stops = 0; let mut over = 0.0f32; let mut t = 0.0; let mut last = 0; while stops < 4 && t < 1500.0 { d.step(); t += DT; over = over.max(d.out[0] - d.out[out::LIMIT]); if d.events & event::STOOD != 0 { stops += 1; println!("cab {cab} at {t:.0} s: {:.2} m off the mark", d.err); assert!(d.err.abs() < 1.5); } let _ = &mut last; d.events = 0; }
            println!("over the limit by {over:.1} km/h at most"); assert!(stops == 4 && over < 3.0, "{stops} {over}"); }
    }
}
