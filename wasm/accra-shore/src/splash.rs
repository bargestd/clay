//! What water does when something goes into it, moves in it and comes out (docs/research/sea-shore/03-interaction.md 4.5,
//! 4.6): each foot, hoof, paw and tyre told (touches.rs), each body dropped in, each Splash point set in the editor, made
//! into sprays of drops, a crown, a jet and rings, by its energy and by how deep the water is there; and what runs off a
//! wet leg on dry sand; and the sand it stirs up from under the water. What comes out is what the page draws, `INST` floats each: src/render/shore/splash.ts copies it
//! into its buffers and the GPU does the rest from the clock.
//!
//! Cost: a mark, one look at the sea's block. Nothing is kept but a row for each of 1,024 creatures and vehicles.
use crate::read::Water;
use crate::touches::Touches;
use accra_touch::{Touch, BODY, CLAW, CLOVEN, FOOT, HOOF, PAW, RUN, WHEEL};
use wasm_bindgen::prelude::*;

/// floats an instance: a group of drops, a crown, a ring, a dark spot a drip leaves, or a cloud of stirred sand
pub const INST: usize = 12;
/// drops in a group
pub const DROPS: f32 = 16.0;
/// how a group of drops goes: a burst all round, a fan low ahead, a tyre's fling, a drip, a spray up off a rock, a jet
const BURST: f32 = 0.0;
const FAN: f32 = 1.0;
const FLING: f32 = 2.0;
const DRIP: f32 = 3.0;
const SPRAY: f32 = 4.0;
const JET: f32 = 5.0;
/// clumps of spray too fine to draw drop by drop, each a torn patch of it
const PUFF: f32 = 6.0;
/// torn film and handfuls of round drops, thrown one way: a big thing's crown as it breaks up (src/render/shore/splash.ts 8, 9)
const FILM: f32 = 8.0;
const BEADS: f32 = 9.0;
const G: f32 = 9.81;

/// one creature or vehicle's wetness: when it was last in water (s), how deep, its last mark, how far its wheels have rolled lately (m)
#[derive(Clone, Copy)]
struct Wet { t: f32, deep: f32, last: f32, run: f32 }
/// a Splash point: x, y, z, how high it throws (m), how often (s), tied to the surf; when it next goes, and the edge's way then
struct Point { x: f64, y: f32, z: f64, high: f32, every: f32, surf: bool, next: f32, up: bool, n: u32 }

pub struct Splashes {
    /// groups of drops, crowns, rings, dark spots, clouds of sand: how many the page's preset lets a splash have of the first two
    out: [Vec<f32>; 5],
    most: f32,
    crowns: bool,
    /// a thing dropped is drawn drop by drop on the page (plunge.rs): what is told of it here is its spray and its ring
    fine: bool,
    /// whether the sand they stir up is wanted (Quality.shoreCloud)
    pub(crate) stirs: bool,
    all: Vec<f32>,
    wet: Vec<Wet>,
    points: Vec<Point>,
    dice: u32,
}
impl Default for Splashes {
    fn default() -> Self { Splashes { out: Default::default(), most: 0.0, crowns: false, fine: false, stirs: false, all: Vec::new(), wet: Vec::new(), points: Vec::new(), dice: 1 } }
}

impl Splashes {
    fn die(&mut self) -> f32 {
        let mut h = self.dice;
        self.dice = self.dice.wrapping_add(1);
        h ^= h >> 16; h = h.wrapping_mul(0x7feb352d); h ^= h >> 15; h = h.wrapping_mul(0x846ca68b); h ^= h >> 16;
        (h & 0xffffff) as f32 / 16777216.0
    }
    /// `n` drops: thrown `high` metres up from a ring of radius `r` about (x, z), each `drop` m wide, `ahead` its share of the way
    #[allow(clippy::too_many_arguments)]
    fn drops(&mut self, at: [f32; 3], t: f32, way: [f32; 2], high: f32, drop: f32, r: f32, floor: f32, how: f32, n: f32) {
        let n = n.min(self.most * DROPS);
        let mut left = n;
        while left >= 1.0 {
            let here = left.min(DROPS);
            let die = self.die();
            self.out[0].extend([at[0], at[1], at[2], t, way[0], way[1], high, drop, r, floor, how + 0.99 * here / DROPS, die]);
            left -= DROPS;
        }
    }
    fn ring(&mut self, at: [f32; 3], t: f32, strong: f32, wide: f32, deep: f32, foam: f32) {
        // (rings run at the speed of ripples in that depth, 1.6 m/s at the most, and are soon gone in a film)
        let fast = (G * deep.clamp(0.004, 0.25)).sqrt();
        let life = if deep < 0.05 { 0.5 } else { 2.2 };
        let die = self.die();
        self.out[2].extend([at[0], at[1], at[2], t, strong, wide, fast, life, foam, deep, 0.0, die]);
    }
    /// something of `mass` kg and `wide` m goes in at `speed` m/s, the way it goes (x, z; its length how much of it is ahead)
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn hit(&mut self, x: f32, z: f32, q: &Water, t: f32, way: [f32; 2], mass: f32, speed: f32, wide: f32) {
        if self.most <= 0.0 || q.depth < 0.004 { return; }
        let e = 0.5 * mass * speed * speed;
        let at = [x, q.level, z];
        let floor = q.level - q.depth;
        // (no more water goes up than lies there to be thrown: a thing much wider than the water is deep strikes the bed. A body falling in a hand's depth of the wash
        // stood in a white crown a metre high, 25 Dec 2026. A foot's or a hoof's width is the measure: theirs is as it was)
        let held = (q.depth / (0.6 * (wide - 0.13)).max(0.004)).min(1.0).sqrt();
        let high = (0.08 * e.max(0.01).powf(0.42)).min(7.0) * held;
        let drop = (0.0035 + 0.0011 * e.max(1.0).ln()).min(0.014);
        let n = 14.0 * e.sqrt() * held;
        if q.depth < 0.05 {
            // a film: no crown, a low fan along the way it goes
            self.drops(at, t, way, high * 0.6, drop, wide * 0.5, floor, FAN, n * (0.4 + 12.0 * q.depth));
            self.ring(at, t, 0.35, wide, q.depth, 0.25);
            return;
        }
        self.drops(at, t, way, high, drop, wide * 0.5, floor, BURST, n * 0.75);
        // (most of what a hard one throws up is spray, white and torn)
        if e > 4.0 { self.drops(at, t, way, high * 0.8, 0.05 + 0.3 * wide * held, wide * 0.45, floor, PUFF, (3.5 * e.powf(0.27) * held).min(self.most * 4.0)); }
        self.ring(at, t, (0.45 + 0.1 * e.max(1.0).ln()).min(1.0), wide, q.depth, (e / 40.0).min(1.0));
        if e > 60.0 && self.crowns {
            let h = high.min((0.3 + 1.1 * wide) * held).max(0.2 * held);
            let die = self.die();
            self.out[1].extend([at[0], at[1], at[2], t, way[0], way[1], h, wide * 0.5, (wide * speed).sqrt() * 0.55, 0.0, (wide / 0.4).min(1.0), die]);
        }
        // the hole closes and throws a jet up its middle, where the water is deeper than the thing is wide
        if e > 60.0 && q.depth > wide {
            let late = 4.0 / 3.0 * (wide / G).sqrt();
            let up = (0.35 * speed * speed / (2.0 * G)).min(2.5 * wide).max(0.15);
            self.drops(at, t + late, [0.0, 0.0], up, drop * 1.6, wide * 0.08, floor, JET, 12.0 + 24.0 * wide);
            self.ring(at, t + late * 2.0, 0.5, wide * 0.6, q.depth, 0.6);
        }
    }
    /// a thing gone in that the page draws itself near the eye: the spray it is torn into, the more the harder it struck, and its ring
    fn heave(&mut self, x: f32, z: f32, q: &Water, t: f32, mass: f32, speed: f32, wide: f32) {
        let e = 0.5 * mass * speed * speed;
        let (at, floor) = ([x, q.level, z], q.level - q.depth);
        // (its rings are the page's: plunge.rs)
        if self.most <= 0.0 || e < 90.0 { return; }
        let size = (wide * 0.5 / 0.1).sqrt();
        let up = (3.0 * size).min(0.55 * speed * (1.0 + 0.35 * (wide * 5.0).ln()).max(0.6));
        let high = up * up / (2.0 * G);
        let ways = (5.0 + 3.0 * size).min(self.most) as usize;
        let turn = self.die() * 6.2832;
        for k in 0..ways {
            let a = turn + 6.2832 * (k as f32 + 0.5 * self.die()) / ways as f32;
            let (s, c) = a.sin_cos();
            let h = high * (0.6 + 0.7 * self.die());
            let from = [x + s * wide * 0.5, q.level, z + c * wide * 0.5];
            let out = up * (0.42 + 0.2 * self.die());
            let late = 0.05 * size * self.die();
            self.drops(from, t + late, [s * out, c * out], h, 0.05 + 0.14 * wide, wide * 0.16, floor, FILM, 5.0 + 3.0 * size);
            self.drops(from, t + 0.06 * size, [s * out * 1.15, c * out * 1.15], h * 1.15, 0.05 + 0.06 * wide, wide * 0.2, floor, BEADS, 8.0);
        }
        self.drops(at, t, [0.0, 0.0], high * 0.8, 0.05 + 0.3 * wide, wide * 0.45, floor, PUFF, (1.6 * e.powf(0.27)).min(self.most * 4.0));
    }
    /// sand stirred up from the bed at a place, `r` m wide at first, `much` of it (0 to 1), carried off at (vx, vz) m/s: none out of a film,
    /// and less of it seen the more water lies over it
    fn stir(&mut self, x: f32, z: f32, t: f32, deep: f32, r: f32, much: f32, go: [f32; 2]) {
        let s = ((deep - 0.02) / 0.08).clamp(0.0, 1.0);
        let much = much * s * s * (3.0 - 2.0 * s) * (1.0 - 0.6 * (deep / 1.4).min(1.0));
        if !self.stirs || much < 0.03 || deep > 1.6 { return; }
        let die = self.die();
        self.out[4].extend([x, z, r, t, much.min(1.0), go[0], go[1], die, 0.0, 0.0, 0.0, 0.0]);
    }
    /// a mark told by writer `who`, and the water there; `up`: the way up the beach (x, z)
    pub(crate) fn mark(&mut self, m: &Touch, who: usize, q: Option<Water>, up: [f32; 2], ground: f32) {
        if self.most <= 0.0 { return; }
        if self.wet.is_empty() { self.wet = vec![Wet { t: -1e6, deep: 0.0, last: -1e6, run: 0.0 }; 1024]; }
        let what = m.what();
        let row = (who & 3) << 8 | m.whose() as usize;
        let mut w = self.wet[row];
        let since = (m.t - w.last).max(0.0);
        let (s, c) = m.dir.sin_cos();
        let run = m.flags() & RUN != 0;
        if what == WHEEL { w.run = w.run * (-since / 0.3).exp() + m.len; }
        w.last = m.t;
        let q = q.filter(|q| q.depth >= 0.004);
        if let Some(q) = q {
            if m.t - w.t > 2.0 { w.deep = 0.0; }
            w.t = m.t;
            w.deep = w.deep.max(q.depth).min(1.6);
            // (the sand goes with the water, and a little with whoever kicked it up)
            let go = |v: f32| [up[0] * q.speed * 0.7 + s * v, up[1] * q.speed * 0.7 + c * v];
            match what {
                WHEEL => {
                    // (four wheels tell of each stretch, a motorbike's two)
                    let v = w.run / (0.3 * if m.shape() == accra_touch::BIKE { 2.0 } else { 4.0 });
                    let mass = 1000.0 * m.size() * q.depth.min(0.3) * m.len.min(1.0);
                    let e = 0.075 * mass * v * v;
                    if v > 0.6 {
                        self.stir(m.x, m.z, m.t, q.depth, m.size() * 0.9, 0.35 + 0.65 * (v / 5.0).min(1.0), go((v * 0.12).min(1.0)));
                        let high = (0.05 * v * v / G * (4.0 * q.depth.min(0.25)).sqrt() + 0.03).min(2.2);
                        self.drops([m.x, q.level, m.z], m.t, [s * v, c * v], high, 0.005, m.size() * 0.5, q.level - q.depth, FLING, 6.0 * e.sqrt());
                        if v > 2.5 { self.drops([m.x, q.level, m.z], m.t, [s * v, c * v], high, 0.05 + 0.25 * high, m.size() * 0.5, q.level - q.depth, PUFF, (v * q.depth.min(0.3) * 6.0).min(12.0)); }
                        self.ring([m.x, q.level, m.z], m.t, 0.4, m.size() * 1.5, q.depth, (v / 8.0).min(0.8));
                    }
                }
                _ => {
                    // (a shin or a hoof at its own speed: about 1 J walking, 13 running, a trotting horse's 27)
                    let (mass, v, wide) = match what {
                        FOOT => (1.6, if run { 4.0 } else { 1.2 }, 0.12),
                        HOOF => (2.4, if run { 4.8 } else { 2.0 }, 0.13),
                        CLOVEN => (1.6, if run { 4.2 } else { 1.7 }, 0.09),
                        PAW => (0.3, if run { 5.0 } else { 1.8 }, 0.05),
                        CLAW => (0.04, 1.4, 0.03),
                        BODY => (m.len, m.press, m.size() * 2.0),
                        _ => return,
                    };
                    let way = if what == BODY { [0.0, 0.0] } else { [s * v, c * v] };
                    self.hit(m.x, m.z, &q, m.t, way, mass, v, wide);
                    self.stir(m.x, m.z, m.t, q.depth, wide * 1.3 + 0.03, if what == BODY { (mass * v / 120.0).min(1.0) } else { (0.3 + 0.35 * (mass * v).sqrt() * 0.7).min(1.0) }, go(if what == BODY { 0.0 } else { 0.08 * v }));
                }
            }
        } else if what != BODY && w.deep > 0.0 {
            // out of the water: it runs off, fast and then in drips (skin 8 s, cloth and fur 25, paint 5)
            let ago = m.t - w.t;
            let slow = match what { WHEEL => 5.0, FOOT if w.deep < 0.45 => 8.0, _ => 25.0 };
            let much = 34.0 * (w.deep / 0.4).min(1.0) * match what { PAW => 0.6, CLAW => 0.1, WHEEL => 0.35, _ => 1.0 } * (-ago / slow).exp();
            if much < 0.4 { w.deep = 0.0; }
            let n = much.floor() + if self.die() < much.fract() { 1.0 } else { 0.0 };
            if n >= 1.0 {
                // (along the next stride, from as high as the water stood)
                let step = if run { 1.3 } else { 0.6 };
                self.drops([m.x, ground, m.z], m.t, [s * step, c * step], (w.deep * 0.9).clamp(0.06, 1.1), 0.0032, 0.09, ground, DRIP, n);
                for _ in 0..((n / 5.0).ceil() as usize) {
                    let (a, b, r) = (self.die(), self.die() - 0.5, self.die());
                    self.out[3].extend([m.x + s * step * a + c * b * 0.3, m.z + c * step * a - s * b * 0.3, 0.009 + 0.016 * r * r, m.t + 0.2 * a, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
                }
            }
        }
        self.wet[row] = w;
    }
}

#[wasm_bindgen]
impl Touches {
    /// Quality.shoreSplash: how many groups of drops one splash may have, and whether the big ones throw a crown (0: none of this)
    /// `fine`: what is dropped is drawn by the page itself (Quality.shoreDrops)
    /// `stirs`: the sand stirred up under the water is told of too (Quality.shoreCloud)
    pub fn splashing(&mut self, most: f32, crowns: bool, fine: bool, stirs: bool) {
        (self.splash.most, self.splash.crowns, self.splash.fine, self.splash.stirs) = (most, crowns, fine, stirs);
    }
    /// something of `mass` kg and `wide` m going in at `speed` m/s at a world place, `now`; false where there is no water
    pub fn dropped(&mut self, x: f64, z: f64, mass: f32, speed: f32, wide: f32, now: f32) -> bool {
        let Some(q) = self.wash.at(x as f32, z as f32).filter(|q| q.depth > 0.004) else { return false };
        let (x, z) = ((x - self.ox) as f32, (z - self.oz) as f32);
        // (what goes in where it is shallow strikes the bed)
        if speed > 0.0 { self.splash.stir(x, z, now + 0.1, q.depth, wide * 0.8, (mass * speed / 60.0).min(1.0) * (1.0 - q.depth / (1.0 + 2.0 * wide)).max(0.0), [0.0, 0.0]); }
        if self.splash.fine { self.splash.heave(x, z, &q, now, mass, speed, wide); } else { self.splash.hit(x, z, &q, now, [0.0, 0.0], mass, speed, wide); }
        true
    }
    /// the Splash points: x, y, z (world m), how high (m), how often (s), 1 tied to the surf; six floats each
    pub fn splash_points(&mut self, p: &[f64], now: f32) {
        self.splash.points = p.chunks_exact(6).enumerate().map(|(k, q)| Point { x: q[0], y: q[1] as f32, z: q[2], high: q[3] as f32, every: (q[4] as f32).max(0.2),
            surf: q[5] > 0.5, next: now + 0.37 * k as f32 % q[4].max(0.2) as f32, up: false, n: 0 }).collect();
    }
    /// the points whose time has come (`near` m about (x, z)); the surf's go as the wash turns to run up, at least `every` apart
    pub fn spout(&mut self, x: f64, z: f64, near: f64, now: f32) {
        if self.splash.most <= 0.0 { return; }
        let mut pts = std::mem::take(&mut self.splash.points);
        for p in &mut pts {
            if now < p.next || (p.x - x).hypot(p.z - z) > near { continue; }
            let mut much = 1.0;
            if p.surf {
                let q = self.wash.at(p.x as f32, p.z as f32);
                let on = q.is_some_and(|q| q.speed > 0.4 || (q.tip > -0.5 && q.tip + 0.05 >= q.high));
                let was = std::mem::replace(&mut p.up, on);
                if q.is_some() && (!on || was) { continue; }
            }
            much *= 0.7 + 0.6 * self.splash.die();
            let h = p.high * much;
            p.next = now + p.every * (0.75 + 0.5 * self.splash.die());
            p.n += 1;
            let (at, r) = ([(p.x - self.ox) as f32, p.y, (p.z - self.oz) as f32], 0.12 + 0.12 * p.high);
            let floor = p.y - 0.4;
            let (a, b) = (self.splash.die() - 0.5, self.splash.die() - 0.5);
            // (a hard throw, then what is left of it a little later and lower)
            self.splash.drops(at, now, [a, b], h, 0.009, r, floor, SPRAY, 90.0 * p.high.sqrt() + 30.0);
            self.splash.drops(at, now + 0.12, [a, b], h * 0.6, 0.006, r * 1.4, floor, SPRAY, 60.0 * p.high.sqrt());
            self.splash.drops(at, now, [a, b], h * 0.9, 0.12 + 0.1 * p.high, r, floor, PUFF, 10.0 + 14.0 * p.high);
            self.splash.drops(at, now + 0.15, [a, b], h * 0.55, 0.12 + 0.08 * p.high, r * 1.6, floor, PUFF, 6.0 + 8.0 * p.high);
        }
        self.splash.points = pts;
    }
    /// what there is to draw, put one after another in `splash_sheet`: groups of drops, crowns, rings, dark spots, clouds of sand (how many of each)
    pub fn splashed(&mut self) -> Vec<u32> {
        let s = &mut self.splash;
        s.all.clear();
        s.out.iter_mut().map(|o| { s.all.extend_from_slice(o); let n = (o.len() / INST) as u32; o.clear(); n }).collect()
    }
    pub fn splash_sheet(&self) -> *const f32 { self.splash.all.as_ptr() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use accra_touch::{kind, WORDS, Writer, BY_ANIMALS, BY_GAME};

    fn sea() -> Touches {
        let mut t = Touches::new(64);
        t.splashing(20.0, true, false, true);
        let mut s = crate::wash::StandIn::new(&(0..160).flat_map(|k| [9000.0 + k as f32, 5300.0, 0.0, -1.0]).collect::<Vec<f32>>());
        s.step(0.0);
        let to = t.sea_room(s.len());
        unsafe { std::ptr::copy_nonoverlapping(s.block(), to, s.len()) };
        t.washed(0.0);
        t
    }
    fn tell(t: &mut Touches, who: u32, m: &[(f64, f64, Touch)], now: f32) -> Vec<u32> {
        let mut w = Writer::new(who);
        w.window(9080.0, 5300.0, 80.0, 64);
        for (x, z, q) in m { w.push(*x, *z, *q); }
        let (p, n) = w.sheet();
        let r = t.room(n + 1);
        unsafe { std::ptr::copy_nonoverlapping(p, r, (n + 1) * WORDS) };
        t.take(now);
        t.splashed()
    }

    #[test]
    fn harder_and_deeper_throw_more_and_a_wet_leg_drips() {
        let mut t = sea();
        let foot = |f: u32| Touch { kind: kind(FOOT, 0.28, f, 0, 7), press: 55.0, y: 1.0, ..Touch::default() };
        // 12 m out is 72 cm deep; on the dry beach, nothing
        let dry = tell(&mut t, BY_GAME, &[(9080.0, 5290.0, foot(0))], 1.0);
        assert_eq!(dry, [0; 5]);
        let walk = tell(&mut t, BY_GAME, &[(9080.0, 5312.0, foot(0))], 2.0);
        assert!(walk[0] == 1 && walk[1] == 0 && walk[2] == 1 && walk[4] == 1, "{walk:?}");
        let cloud: Vec<f32> = t.splash.all[(walk[0] + walk[1] + walk[2] + walk[3]) as usize * INST..].to_vec();
        assert!(cloud.len() == INST && cloud[4] > 0.1 && cloud[4] <= 1.0 && cloud[2] < 0.5, "{cloud:?}");
        let level = t.splash.all[1];
        assert!(level.abs() < 0.01, "at the sea's level: {level}");
        let hoof = Touch { kind: kind(HOOF, 0.14, RUN, 0, 3), press: 200.0, y: 0.0, ..Touch::default() };
        let run = tell(&mut t, BY_ANIMALS, &[(9080.0, 5312.0, hoof)], 2.2);
        assert!(run[0] > walk[0] && t.splash.all[(run[0] + run[1] + run[2] + run[3]) as usize * INST + 4] > cloud[4], "{run:?}");
        // out again: drips and their spots, fewer and fewer
        let a = tell(&mut t, BY_GAME, &[(9080.0, 5290.0, foot(0))], 3.0);
        assert!(a[0] >= 1 && a[3] >= 1 && a[2] == 0 && a[4] == 0, "{a:?}");
        let first = t.splash.all[10];
        for k in 0..400 { tell(&mut t, BY_GAME, &[(9080.0, 5290.0, foot(0))], 4.0 + k as f32 * 0.5); }
        assert_eq!(tell(&mut t, BY_GAME, &[(9080.0, 5290.0, foot(0))], 260.0), [0; 5]);
        assert!(first > DRIP);
        // a coconut from 12 m, a person, a car
        assert!(t.dropped(9080.0, 5320.0, 1.5, 15.3, 0.2, 300.0));
        let nut = t.splashed();
        assert!(t.dropped(9080.0, 5320.0, 75.0, 4.4, 0.5, 300.0));
        let person = t.splashed();
        assert!(nut[1] == 1 && person[0] > nut[0] && !t.dropped(9080.0, 5280.0, 75.0, 4.4, 0.5, 300.0), "{nut:?} {person:?}");
        assert!(t.splash.all.iter().all(|v| v.is_finite()));
    }
    #[test]
    fn a_body_told_in_the_water_splashes_where_nothing_is_known_of_it() {
        let mut t = sea();
        let body = |f: u32, y: f32| Touch { kind: kind(BODY, 0.45, f, 0, 5), press: 6.0, len: 75.0, y, ..Touch::default() };
        // (a pond, or the sea out past the wash: only whoever told knows how high it stands)
        assert_eq!(tell(&mut t, BY_GAME, &[(9080.0, 5250.0, body(0, 4.26))], 1.0), [0; 5], "over dry land, nothing");
        let n = tell(&mut t, BY_GAME, &[(9080.0, 5250.0, body(accra_touch::WET, 4.26))], 2.0);
        assert!(n[0] >= 1 && (t.splash.all[1] - 4.26).abs() < 0.3, "{n:?} at {}", t.splash.all[1]);
        assert!(t.splash.all.iter().all(|v| v.is_finite()));
    }
    #[test]
    fn a_body_throws_no_more_than_the_water_there_is() {
        // (75 kg, 0.9 m wide, at 6 m/s; how high the crown stands and the drops go)
        let of = |depth: f32, mass: f32, speed: f32, wide: f32| {
            let mut t = sea();
            t.splash.hit(0.0, 0.0, &Water { level: depth, depth, speed: 0.0, s: 0.0, tip: 0.0, high: 0.0, foot: depth, start: 0.25, up: [0.0, 1.0] }, 1.0, [0.0, 0.0], mass, speed, wide);
            (t.splash.out[1].get(6).copied().unwrap_or(0.0), t.splash.out[0][6], t.splash.out[0].len())
        };
        let (deep, hand, film) = (of(1.0, 75.0, 6.0, 0.9), of(0.06, 75.0, 6.0, 0.9), of(0.04, 75.0, 6.0, 0.9));
        assert!(deep.0 > 1.2 && deep.1 > 1.5, "{deep:?}");
        assert!(hand.0 > 0.2 && hand.0 < 0.5 && hand.1 < 0.65 && hand.2 < deep.2, "{hand:?}");
        assert!(film.0 == 0.0 && film.1 < 0.4, "{film:?}");
        // (a running foot's splash is as it was)
        assert_eq!(of(0.06, 1.6, 4.0, 0.12).1, of(1.0, 1.6, 4.0, 0.12).1);
    }
    #[test]
    fn a_splash_point_keeps_its_time() {
        let mut t = sea();
        t.splash_points(&[9080.0, 0.5, 5301.0, 2.0, 4.0, 0.0], 0.0);
        let n: u32 = (0..400).map(|k| { t.spout(9080.0, 5300.0, 60.0, k as f32 * 0.1); (t.splashed()[0] > 0) as u32 }).sum();
        assert!((7..=14).contains(&n), "{n} times in 40 s, asked for every 4");
        t.spout(9500.0, 5300.0, 60.0, 100.0);
        assert_eq!(t.splashed()[0], 0, "too far to be seen");
    }
}
