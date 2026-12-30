//! What is heard of unit 002 (docs/research/train, step 4; Kobina, 29 Dec 2026: "build the doors, lights and sounds"). Recordings only, played by the game's own
//! mixer (wasm/accra-audio: the orders of the numbers are its layout.rs's); here is decided what sounds, how loud, from where, by what the train does.
//! Its two diesels are two of the mixer's engines, on the coach's recordings, at the driving's own revs and pull. Wheels, squeal, horn, buzzer and the doors'
//! warning run on (tools/sound/bank.py RUNS). Air, starters, doors and each axle over a rail joint are one-shots.
//! Cost: a call a frame, nothing allocated.
use crate::doors::{self, CAB_L, INNER, TOILET, WAY_R};
use crate::drive::{ctl, event, out, Drive};
use crate::pesa::{AXLE, AXLE_J, BOGIE};
use crate::solid::{dot, sub, V3};

pub const ENG: usize = 12; pub const RUN: usize = 5; pub const RUNS: usize = 4; pub const SHOT: usize = 9; pub const SHOTS: usize = 12;
/// the mixer's one-shots used: a starter, a car's door (a slam; a latch), air let go, a thin door's knock, a push button
const CRASH: f32 = 1.0; const PANES: f32 = 2.0; const STARTER: f32 = 14.0; const DOOR: f32 = 15.0; const AIR: f32 = 23.0; const THIN: f32 = 34.0; const KNOCK: f32 = 32.0; const WAY: f32 = 46.0; const JOINT: f32 = 47.0;
/// what runs on (src/sound/bus.ts RUN): wheels rolling, brakes squealing, the horn, the driver's buzzer, the doors' warning
const ROLL: f32 = 4.0; const SQUEAL: f32 = 5.0; const HORN_RUN: f32 = 6.0; const BUZZ: f32 = 7.0;
/// the horn's low note against its high (a railcar's two: about 370 and 311 Hz)
const LOW: f32 = 0.84;
/// it is heard as if this much nearer: a horn is some 20 dB over an engine, and a loop's level goes no higher than 2
const HORN_NEAR: f32 = 0.125; const WARN: f32 = 8.0;
/// where things are in a car: its engine, its bogies' middle, its horn; its doors (|y| to the side they are on)
const ENGINE: V3 = [6.2, 0.0, 0.7]; const WHEELS: V3 = [9.5, 0.0, 0.4]; const HORN: V3 = [19.6, 0.0, 3.4];
/// how far the train is heard (m)
const FAR: f32 = 420.0;

pub struct Sounds {
    /** the sound on trial (its place in TESTS, -1: none) and for how long; how loud each kind is */ trial: [f32; 2], pub level: [f32; 5],
    /** how long its rails are, bolted end to end (m); 0: welded, and no beat of the wheels */ pub rails: f32,
    pub eng: [f32; ENG * 2], pub run: [f32; RUN * RUNS], pub shot: [f32; SHOT * SHOTS], pub n: usize,
    /** what walls keep of each engine; how shut in the ear is, how big its room (m) */ pub hear: [f32; 4],
    was: [[f32; doors::N]; 2], cyl: f32, crank: f32, s: f64, far: [f32; 2], seed: f32, buzz: f32, warn: f32, quiet: f32, set: bool,
}
impl Default for Sounds { fn default() -> Self { Sounds { trial: [-1.0, 0.0], level: [1.0; 5], rails: 0.0, eng: [0.0; ENG * 2], run: [0.0; RUN * RUNS], shot: [0.0; SHOT * SHOTS], n: 0, hear: [0.0; 4], was: [[0.0; doors::N]; 2], cyl: 0.0, crank: 0.0, s: 0.0, far: [-1.0; 2], seed: 0.0, buzz: 0.0, warn: 0.0, quiet: 0.0, set: false } } }
pub struct Ear { pub at: V3, /** to its right */ pub right: V3 }

fn at(w: &[f32], q: V3) -> V3 { [0, 1, 2].map(|k| w[k] * q[0] + w[4 + k] * q[2] - w[8 + k] * q[1] + w[12 + k]) }
/// a point in a car's own axes (its matrix turns and moves only)
fn within(w: &[f32], p: V3) -> V3 { let d = sub(p, [w[12], w[13], w[14]]); let a = |k: usize| dot(d, [w[k], w[k + 1], w[k + 2]]); [a(0), -a(8), a(4)] }
fn door_at(d: usize) -> V3 { let s = if d == WAY_R || d == CAB_L + 1 { -1.0 } else { 1.0 }; if d < 2 { [9.38, 1.4 * s, 2.2] } else if d < 4 { [18.4, 1.4 * s, 2.2] } else if d == INNER { [18.03, 0.0, 2.2] } else { [5.3, -0.2, 2.2] } }

impl Sounds {
    fn from(ear: &Ear, p: V3) -> (f32, f32) { let d = sub(p, ear.at); let l = dot(d, d).sqrt(); (l.max(0.5), (dot(d, ear.right) / l.max(0.8)).clamp(-1.0, 1.0)) }
    fn hit(&mut self, kind: f32, strength: f32, from: (f32, f32), param: f32, behind: f32) {
        if self.n >= SHOTS || from.0 > FAR { return; } self.seed = (self.seed + 7919.0) % 1_000_003.0; let o = self.n * SHOT; self.n += 1;
        self.shot[o..o + SHOT].copy_from_slice(&[kind, strength, from.0, from.1, self.seed, 0.0, param, 0.0, behind]);
    }
    /// one frame, then each kind's own level, or the one sound on trial
    pub fn step(&mut self, d: &mut Drive, w: &[f32; 32], ear: &Ear, dt: f32) { self.play(d, w, ear, dt); if self.trial[0] >= 0.0 { self.on_trial(dt); } self.levelled(); }
    /// one frame: the driving, where its two cars stand (three's matrices, green then red), the ear
    fn play(&mut self, d: &mut Drive, w: &[f32; 32], ear: &Ear, dt: f32) {
        self.n = 0; let ev = std::mem::take(&mut d.events); let (o, open) = (d.out, d.doors.open); let v = o[out::KMH].abs() / 3.6; let live = o[out::LIVE] > 0.5;
        if !self.set { self.set = true; self.was = open; self.cyl = o[out::CYL]; self.far = [-1.0; 2]; }
        // ---- in the train, and how shut: in a cab, a saloon or neither
        let mut inside = 0.0f32; let mut cab = false;
        for c in 0..2 { let p = within(&w[c * 16..c * 16 + 16], ear.at); if p[0] > -0.2 && p[0] < 20.3 && p[1].abs() < 1.42 && p[2] > 1.2 && p[2] < 3.75 { cab = p[0] > 18.05; let a = &open[c]; let gap = if cab { a[2].max(a[3]).max(0.5 * a[INNER]) } else { a[0].max(a[1]) }; inside = 1.0 - 0.55 * gap; } }
        // (what is under the floor or out in front comes through it)
        let floor = 0.78 * inside;
        self.hear = [floor, floor, 0.35 * inside, if cab { 2.0 } else { 5.0 }];
        // ---- the engines
        let pull = d.pull.abs().clamp(0.0, 1.0);
        for c in 0..2 {
            let (l, pan) = Self::from(ear, at(&w[c * 16..], ENGINE)); let away = if self.far[c] < 0.0 || dt <= 0.0 { 0.0 } else { ((l - self.far[c]) / dt).clamp(-60.0, 60.0) }; self.far[c] = l;
            // (one that stands still is let run down, then nobody's)
            let rpm = o[out::RPM + c]; let runs = d.engine[c] > 0.5; let near = (1.0 - l / FAR).clamp(0.0, 1.0); let r = &mut self.eng[c * ENG..(c + 1) * ENG];
            if near <= 0.0 { r.fill(0.0); continue; }
            r.copy_from_slice(&[9001.0 + c as f32, 8.0, 512.0 * c as f32 + 77.0, v, pull, rpm, o[out::GEAR], l, pan, away, if runs { 1.0 } else { 5.0 }, near.min(0.25) * 4.0]);
        }
        // ---- what runs on
        let mut lane = |k: usize, what: f32, rate: f32, level: f32, from: (f32, f32)| self.run[k * RUN..(k + 1) * RUN].copy_from_slice(&if level > 0.0 && from.0 < FAR { [what, rate, level, from.0, from.1] } else { [0.0; RUN] });
        let nearest = |q: V3| -> (f32, f32) { let (a, b) = (Self::from(ear, at(&w[..16], q)), Self::from(ear, at(&w[16..], q))); if a.0 < b.0 { a } else { b } };
        // (as if nearer: under a pulling engine they were 12 dB too low to be heard)
        let dull = 1.0 - 0.5 * inside; let wheels = nearest(WHEELS); let wheels = if wheels.0 < FAR { (wheels.0 * 0.4, wheels.1) } else { wheels };
        // (off the rails they grind through the stones: lower, and louder)
        let ground = d.off != 0; lane(0, ROLL, if ground { 0.42 + v / 60.0 } else { (0.55 + v / 33.0).min(1.5) }, if v > 0.4 { if ground { (0.5 + v / 9.0).min(1.9) } else { (v / 16.0).min(1.3) * dull } } else { 0.0 }, wheels);
        let hard = o[out::CYL].max(o[out::CYL + 1]); lane(1, SQUEAL, 0.92 + 0.02 * v, if v > 0.25 && v < 9.0 && hard > 0.6 { ((9.0 - v) / 9.0) * (hard / 3.0).min(1.0) * dull } else { 0.0 }, wheels);
        let nose = Self::from(ear, at(&w[d.cab as usize * 16..], HORN)); let (hi, lo) = (d.c[ctl::HORN_HI] > 0.5, d.c[ctl::HORN_LO] > 0.5); let blown = live && d.main > 3.0 && (hi || lo);
        lane(2, HORN_RUN, if hi { 1.0 } else { LOW }, if blown { 1.8 * (1.0 - 0.5 * inside) } else { 0.0 }, (nose.0 * HORN_NEAR, nose.1));
        // (the driver's buzzer goes first; else the nearest doorway that is closing)
        self.buzz = if ev & event::BUZZER != 0 { 1.2 } else { (self.buzz - dt).max(0.0) }; let mut from = Self::from(ear, at(&w[d.cab as usize * 16..], [19.0, 0.0, 2.2])); let mut loud = if self.buzz > 0.0 { 0.7 } else { 0.0 };
        // (its lamp blinks; the warning goes on between the blinks)
        self.warn = (self.warn - dt).max(0.0); for v in [6, 7, doors::OUT + 6, doors::OUT + 7] { if d.doors.out[v] > 1.5 { self.warn = 0.6; } }
        if loud == 0.0 && self.warn > 0.0 { for c in 0..2 { for k in 0..2 { if open[c][k] > 0.0 || d.doors.out[c * doors::OUT + 6 + k] > 1.5 { let f = Self::from(ear, at(&w[c * 16..], [9.38, if k == 0 { 1.4 } else { -1.4 }, 3.3])); if loud == 0.0 || f.0 < from.0 { from = f; } loud = 0.5; } } } }
        lane(3, if self.buzz > 0.0 { BUZZ } else { WARN }, 1.0, loud, from);
        // ---- each axle over a rail's end: three bogies, the middle one under the joint
        let was = std::mem::replace(&mut self.s, d.s); let went = (d.s - was).abs();
        if self.rails > 1.0 && went > 0.0 && went < 5.0 && v > 0.3 {
            for (b, half) in [(BOGIE, AXLE), (0.0, AXLE_J), (-BOGIE, AXLE)] { for x in [b + half, b - half] {
                if ((was + x as f64) / self.rails as f64).floor() == ((d.s + x as f64) / self.rails as f64).floor() { continue; }
                let f = Self::from(ear, at(if x < 0.0 { &w[16..] } else { &w[..16] }, [x.abs(), 0.0, 0.1])); if f.0 < 160.0 { self.hit(JOINT, (0.3 + 0.04 * v).min(1.0), f, 1.0, 0.6 * inside); }
            } }
        }
        // ---- what happens once: starters, air, doors
        let mut crank = 0.0f32; for e in 0..2 { crank = crank.max(d.crank[e]); }
        for c in 0..2 { let f = Self::from(ear, at(&w[c * 16..], ENGINE)); let b = self.hear[0]; if crank > 0.0 && self.crank <= 0.0 { self.hit(STARTER, 0.75, f, 6.0, b); } }
        self.crank = crank;
        let under = Self::from(ear, at(&w[..16], [3.0, 0.0, 0.6])); let b = 0.62 * inside;
        if ev & event::VENT != 0 { self.hit(AIR, 1.0, under, 0.0, b * 0.6); }
        // (the cylinders let go: once, as they fall under half of what they held)
        if hard > self.cyl { self.cyl = hard; } else if hard < 0.5 * self.cyl { if self.cyl > 0.9 { self.hit(AIR, (0.25 + 0.15 * self.cyl).min(0.8), under, 0.0, b); } self.cyl = hard; }
        for c in 0..2 { for k in 0..doors::N {
            let (a, z) = (self.was[c][k], open[c][k]); if a == z { continue; } self.was[c][k] = z; let f = Self::from(ear, at(&w[c * 16..], door_at(k))); let b = if inside > 0.0 { 0.0 } else if k >= INNER { 0.6 } else { 0.0 };
            let (goes, ends, shut) = (a == 0.0 || (a == 1.0 && z < 1.0), z == 0.0 || z == 1.0, z == 0.0);
            if k < 2 { if goes { self.hit(AIR, 0.22, f, 0.0, b); } if ends { self.hit(WAY, if shut { 0.6 } else { 0.35 }, f, if shut { 1.0 } else { 11.0 }, b); } }
            else if k < TOILET { if a == 0.0 { self.hit(DOOR, 0.6, f, 1.0, b); } if shut { self.hit(DOOR, if k == INNER { 0.45 } else { 0.8 }, f, 0.0, b); } }
            else if ends { self.hit(THIN, 0.3, f, 0.8, b); }
        } }
        // ---- off the rails, or into the buffers: its knocks as they come, and the panes that go with a hard one
        let j = std::mem::take(&mut d.jolt); self.quiet = (self.quiet - dt).max(0.0);
        if j > 0.4 && self.quiet <= 0.0 { self.quiet = 0.14; let f = under; let b = 0.4 * inside; self.hit(CRASH, (0.12 + 0.11 * j).min(1.0), f, 0.0, b); if j > 2.5 { self.hit(PANES, (0.1 * j).min(1.0), f, 0.0, 0.0); } }
        if ev & doors::event::PRESS != 0 { self.hit(KNOCK, 0.10, (1.0, 0.0), 1.9, 0.0); }
    }
}

/// the sounds one by one, for the ear (the page's buttons): what each is called and how long it goes on (s); then the kinds that have a level of their own
pub const TESTS: [(&str, f32); 18] = [("Engines idling", 5.0), ("Engines pulling away", 12.0), ("Starter", 2.5), ("Horn, high", 1.2), ("Horn, low", 1.2), ("Horn, both notes", 2.0), ("Wheels, slow to fast", 9.0), ("Rail joints, 60 km/h", 6.0), ("Brakes squealing", 3.5),
    ("Air let go", 1.8), ("Doors closing, beeps", 3.5), ("Doors meet and lock", 1.2), ("Doors stop open", 0.8), ("Cab door shut", 1.0), ("Cab door latch", 0.8), ("Toilet door", 0.8), ("Driver's buzzer", 1.5), ("A push button", 0.5)];
pub const LEVELS: [&str; 5] = ["Engines", "Wheels and joints", "Horn", "Brakes and air", "Doors and buzzer"];
impl Sounds {
    pub fn test(&mut self, k: usize) { if k < TESTS.len() { self.trial = [k as f32, 0.0]; } }
    pub fn stop(&mut self) { self.trial[0] = -1.0; }
    /// the sound on trial, alone, from 6 m to the front in the open: everything else is silent till it ends
    fn on_trial(&mut self, dt: f32) {
        let [k, t] = self.trial; let k = k as usize; let (first, long) = (t == 0.0, TESTS[k].1); self.trial[1] = t + dt.max(0.001); if t >= long { self.trial[0] = -1.0; }
        self.eng.fill(0.0); self.run.fill(0.0); self.shot.fill(0.0); self.n = 0; self.hear = [0.0, 0.0, 0.0, 5.0]; if t >= long { return; }
        let f = (6.0, 0.0); let u = t / long;
        let mut run = |what: f32, rate: f32, level: f32, near: f32| self.run[..RUN].copy_from_slice(&[what, rate, level, f.0 * near, 0.0]);
        match k {
            0 | 1 => { let (rpm, gear, v) = if k == 0 { (700.0, 1.0, 0.0) } else { let g = (u * 3.0).floor().min(2.0); (900.0 + 1000.0 * (u * 3.0 - g), g + 1.0, 14.0 * u) }; for c in 0..2 { self.eng[c * ENG..(c + 1) * ENG].copy_from_slice(&[9001.0 + c as f32, 8.0, 512.0 * c as f32 + 77.0, v, if k == 0 { 0.0 } else { 1.0 }, rpm, gear, f.0, 0.0, 0.0, 1.0, 1.0]); } }
            3 | 4 => run(HORN_RUN, if k == 3 { 1.0 } else { LOW }, 1.8, 1.0), 5 => run(HORN_RUN, if u < 0.5 { 1.0 } else { LOW }, 1.8, 1.0),
            6 => { let v = 33.0 * u; run(ROLL, (0.55 + v / 33.0).min(1.5), (v / 16.0).min(1.3), 0.4); }
            7 => { let v = 16.7; let (a, b) = (v * t, v * (t + dt)); for x in [BOGIE + AXLE, BOGIE - AXLE, AXLE_J, -AXLE_J, AXLE - BOGIE, -AXLE - BOGIE] { if ((a + x + 40.0) / 18.3).floor() != ((b + x + 40.0) / 18.3).floor() { self.hit(JOINT, 0.97, f, 1.0, 0.0); } } }
            8 => run(SQUEAL, 1.0, 1.0, 0.4), 10 => run(WARN, 1.0, 0.9, 1.0), 16 => run(BUZZ, 1.0, 0.7, 1.0),
            _ if first => { let (a, s, p) = match k { 2 => (STARTER, 0.75, 6.0), 9 => (AIR, 1.0, 0.0), 11 => (WAY, 0.6, 1.0), 12 => (WAY, 0.35, 11.0), 13 => (DOOR, 0.8, 0.0), 14 => (DOOR, 0.6, 1.0), 15 => (THIN, 0.3, 0.8), _ => (KNOCK, 0.3, 1.9) }; self.hit(a, s, f, p, 0.0); }
            _ => {}
        }
    }
    /// each kind as loud as the page asks (1: as it is): brought nearer or put farther off, which is how the mixer hears loudness
    fn levelled(&mut self) {
        if self.level == [1.0; 5] { return; } let l = self.level;
        for e in self.eng.chunks_mut(ENG) { if l[0] <= 0.0 { e.fill(0.0); } else { e[7] /= l[0]; } }
        for r in self.run.chunks_mut(RUN) { let g = l[match r[0] as u32 { 4 => 1, 5 => 3, 6 => 2, _ => 4 }]; if g <= 0.0 { r.fill(0.0); } else { r[3] /= g; } }
        for s in self.shot[..self.n * SHOT].chunks_mut(SHOT) { let g = l[if s[0] == JOINT { 1 } else if s[0] == AIR { 3 } else if s[0] == STARTER { 0 } else { 4 }]; s[2] = if g <= 0.0 { 1e5 } else { s[2] / g }; }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drive::{Line, DT};
    const W: [f32; 32] = { let mut w = [0.0; 32]; w[0] = 1.0; w[5] = 1.0; w[10] = 1.0; w[15] = 1.0; w[16] = -1.0; w[21] = 1.0; w[26] = -1.0; w[31] = 1.0; w };
    #[test]
    fn heard() {
        let mut d = Drive::new(); d.line = Line::new(0.0, 10.0, &vec![0.0; 900], &vec![0.0; 900], &vec![120.0; 900], &[], &[]); d.stand(500.0, 0); d.ready();
        let mut s = Sounds::default(); let by = Ear { at: [9.0, 1.7, -6.0], right: [1.0, 0.0, 0.0] }; let mut kinds: Vec<f32> = vec![];
        let go = |d: &mut Drive, s: &mut Sounds, ear: &Ear, secs: f32| { let mut k = vec![]; for _ in 0..(secs * 60.0) as usize { d.step(); d.step(); s.step(d, &W, ear, 2.0 * DT); for h in s.shot[..s.n * SHOT].chunks(SHOT) { k.push(h[0]); } assert!(s.eng.iter().chain(&s.run).chain(&s.hear).all(|v| v.is_finite())); } k };
        assert!(go(&mut d, &mut s, &by, 2.0).is_empty(), "standing, only its engines"); assert!(s.eng[9 - 4] > 600.0 && s.eng[0] > 0.0 && s.run.iter().all(|v| *v == 0.0) && s.hear[0] == 0.0);
        // a cab door opened and shut: its latch, then its slam
        assert_eq!(d.press(0, 2), 1); kinds.extend(go(&mut d, &mut s, &by, 2.0)); assert_eq!(d.press(0, 2), 2); kinds.extend(go(&mut d, &mut s, &by, 2.0)); assert_eq!(kinds.iter().filter(|k| **k == DOOR).count(), 2, "{kinds:?}");
        // the doorways: air at the start and a thud at the end, both cars, each way; the warning runs as they close
        d.c[ctl::DOOR_L] = 1.0; let k = go(&mut d, &mut s, &by, 4.0); assert_eq!((k.iter().filter(|k| **k == AIR).count(), k.iter().filter(|k| **k == WAY).count()), (2, 2), "{k:?}");
        d.c[ctl::DOOR_SHUT] = 1.0; let k = go(&mut d, &mut s, &by, 0.5); assert!(s.run[15] == WARN, "{:?} {k:?}", s.run); go(&mut d, &mut s, &by, 5.0); assert_eq!(s.run[15], 0.0);
        // the horn is there while it is held; from the saloon the engines come through the floor
        d.c[ctl::HORN_LO] = 1.0; s.step(&mut d, &W, &by, 0.016); assert_eq!(s.run[10..12], [HORN_RUN, LOW]); d.c[ctl::HORN_LO] = 0.0; s.step(&mut d, &W, &by, 0.016); assert_eq!(s.run[10], 0.0);
        s.step(&mut d, &W, &Ear { at: [9.0, 2.6, 0.0], right: [1.0, 0.0, 0.0] }, 0.016); assert!(s.hear[0] > 0.5 && s.hear[2] > 0.3);
        // bolted rails: a beat for each of its six axles a rail; welded, none
        d.stand(500.0, 0); d.s = 500.0; s.rails = 18.3; d.out[out::KMH] = 60.0; let ear = &by; let mut n = 0; for k in 0..=1830 { d.s = 500.0 + k as f64 * 0.1; s.step(&mut d, &W, ear, 0.016); n += s.shot[..s.n * SHOT].chunks(SHOT).filter(|h| h[0] == JOINT).count(); } assert_eq!(n, 60);
        s.rails = 0.0; d.s += 40.0; s.step(&mut d, &W, ear, 0.016); assert!(s.shot[..s.n * SHOT].chunks(SHOT).all(|h| h[0] != JOINT));
        // each on trial is heard, and it ends
        for (k, (name, long)) in TESTS.iter().enumerate() { s.test(k); let mut heard = false; for _ in 0..(long * 60.0) as usize + 4 { s.step(&mut d, &W, &by, 1.0 / 60.0); heard |= s.n > 0 || s.run[2] > 0.0 || (s.eng[0] > 0.0 && s.trial[0] >= 0.0); } assert!(heard && s.trial[0] < 0.0, "{name}"); }
        // far off: nothing
        s.step(&mut d, &W, &Ear { at: [9.0, 2.6, 900.0], right: [1.0, 0.0, 0.0] }, 0.016); assert!(s.eng.iter().all(|v| *v == 0.0));
    }
}
