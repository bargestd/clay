//! What touches the ground, as the workers that already know it say so: a foot put down (accra-phys, accra-sim), a hoof
//! or a paw (accra-animals), a stretch a wheel rolled (accra-phys, accra-sim). One record of 32 bytes for all of them
//! (docs/research/sea-shore/03-interaction.md 4.1, docs/research/sea-shore/CONTRACT.md), one list a worker, taken by the
//! shore's worker (accra-shore, src/workers/shore.worker.ts).
//!
//! Cost: with no window set (Quality.shorePrints 0, or nothing sandy near) a writer's test is one compare and nothing is
//! held in memory. With one, a record is written only when a foot comes down or a wheel has rolled on: a few a frame.
//! The list is made once at the preset's cap; what does not fit is counted and dropped, never grown for.

pub mod steps;

/// what touched, `kind`'s lowest byte
pub const FOOT: u32 = 1;
pub const HOOF: u32 = 2;
/// (a hoof in two halves: cattle, goats)
pub const CLOVEN: u32 = 3;
pub const PAW: u32 = 4;
pub const CLAW: u32 = 5;
pub const WHEEL: u32 = 6;
/// a body or a thing gone into the water: `press` its speed (m/s), `len` its mass (kg), `size` half its width (so up to 2.5 m)
pub const BODY: u32 = 7;

/// flags: a left foot; it slid or rolled `len` to here; at a run; a hind foot
pub const LEFT: u32 = 1;
pub const SLID: u32 = 2;
pub const RUN: u32 = 4;
pub const HIND: u32 = 8;
/// a body's flag: into the water, whose face is at `y`; without it whoever draws it finds out whether there is any there
pub const WET: u32 = 1;
/// a sole's shape, in the flags' upper four bits
pub const TRAINER: u32 = 0;
pub const LEATHER: u32 = 1;
pub const FLAT: u32 = 2;
pub const BARE: u32 = 3;
/// a tyre's, in the same bits
pub const CAR: u32 = 0;
pub const QUAD: u32 = 1;
pub const BIKE: u32 = 2;

/// who writes (the header's `who`)
pub const BY_GAME: u32 = 1;
pub const BY_STREET: u32 = 2;
pub const BY_ANIMALS: u32 = 3;

/// 32 bytes. Places are metres from the header's origin: x east, z south, y up
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Touch {
    /// the middle of the sole, the hoof or the tyre's contact, on the ground
    pub x: f32,
    pub z: f32,
    pub y: f32,
    /// when, in seconds from the moment the list is sent: before it (under 0) or ahead (a simulation that is ahead of
    /// the picture knows a foot before it lands)
    pub t: f32,
    /// the way it points: ahead is (sin, cos) in x, z. With a `len`, the way it went: it came from (x - len sin, z - len cos)
    pub dir: f32,
    /// 8 bits what, 8 bits size (a foot's, hoof's or paw's length, a tyre's width, half centimetres), 8 bits flags, 8 bits whose it is
    /// (the same for one creature or vehicle's feet and wheels, in a row of 256)
    pub kind: u32,
    /// the ground's pressure under it (kPa); against water, its speed (m/s)
    pub press: f32,
    /// how far it slid or rolled to here (m; 0 a foot put down); against water, the mass that counts (kg)
    pub len: f32,
}

pub const WORDS: usize = 8;

/// `what`, a size in metres, flags with a sole's shape, and whose, in one word
#[inline]
pub fn kind(what: u32, size: f32, flags: u32, shape: u32, whose: u32) -> u32 {
    what | ((size * 200.0 + 0.5) as u32).min(255) << 8 | (flags & 15 | (shape & 15) << 4) << 16 | (whose & 255) << 24
}

/// a grown person's shoe (m), and how far ahead of the ankle the middle of its sole is
pub const SHOE: f32 = 0.28;
pub const MID: f32 = 0.07;

/// what a sole presses the ground with (kPa) at `speed` along it, having fallen at `fall` (m/s): about 55 at a walk
/// (docs/research/sea-shore/03-interaction.md 3.1), twice that at a run, more off a jump
pub fn sole_press(speed: f32, fall: f32) -> f32 {
    (35.0 + 15.0 * speed + 35.0 * fall).min(260.0)
}

impl Touch {
    pub fn what(&self) -> u32 { self.kind & 255 }
    /// (m)
    pub fn size(&self) -> f32 { (self.kind >> 8 & 255) as f32 * 0.005 }
    pub fn flags(&self) -> u32 { self.kind >> 16 & 15 }
    pub fn shape(&self) -> u32 { self.kind >> 20 & 15 }
    pub fn whose(&self) -> u32 { self.kind >> 24 }
    #[inline]
    pub fn words(&self) -> [u32; WORDS] {
        [self.x.to_bits(), self.z.to_bits(), self.y.to_bits(), self.t.to_bits(), self.dir.to_bits(), self.kind, self.press.to_bits(), self.len.to_bits()]
    }
    #[inline]
    pub fn read(w: &[u32; WORDS]) -> Touch {
        let f = f32::from_bits;
        Touch { x: f(w[0]), z: f(w[1]), y: f(w[2]), t: f(w[3]), dir: f(w[4]), kind: w[5], press: f(w[6]), len: f(w[7]) }
    }
}

/// The list's first 32 bytes: the origin (two f64), how many records follow, how many did not fit, who wrote them.
/// (words, not a struct: the origin's halves carried as they are)
fn head(ox: f64, oz: f64, n: u32, lost: u32, who: u32) -> [u32; WORDS] {
    let (a, b) = (ox.to_bits(), oz.to_bits());
    [a as u32, (a >> 32) as u32, b as u32, (b >> 32) as u32, n, lost, who, 0]
}
/// (origin x, origin z, records, lost, who)
pub fn read_head(w: &[u32; WORDS]) -> (f64, f64, usize, u32, u32) {
    let f = |k: usize| f64::from_bits(w[k] as u64 | (w[k + 1] as u64) << 32);
    (f(0), f(2), w[4] as usize, w[5], w[6])
}

/// One worker's list and the window it writes for.
pub struct Writer {
    who: u32,
    /// the header, then up to `cap` records
    buf: Vec<[u32; WORDS]>,
    cap: usize,
    lost: u32,
    /// the window: its middle (world m) and its radius squared (0: off)
    cx: f64,
    cz: f64,
    r2: f32,
    /// the records' origin: the window's middle when the list was begun, on whole metres
    ox: f64,
    oz: f64,
    /// seconds since the list's first record
    now: f32,
}

impl Writer {
    pub fn new(who: u32) -> Writer {
        Writer { who, buf: Vec::new(), cap: 0, lost: 0, cx: 0.0, cz: 0.0, r2: 0.0, ox: 0.0, oz: 0.0, now: 0.0 }
    }

    /// Write what is within `r` of (x, z) from now on, at most `cap` records a list; `r` 0: nothing, and the list's
    /// memory given back.
    pub fn window(&mut self, x: f64, z: f64, r: f32, cap: usize) {
        if r <= 0.0 || cap == 0 {
            *self = Writer::new(self.who);
            return;
        }
        if cap != self.cap {
            self.buf = Vec::with_capacity(cap + 1);
            self.cap = cap;
            self.lost = 0;
        }
        (self.cx, self.cz, self.r2) = (x, z, r * r);
        if self.buf.len() <= 1 {
            self.begin();
        }
    }

    fn begin(&mut self) {
        (self.ox, self.oz) = (self.cx.round(), self.cz.round());
        self.lost = 0;
        self.now = 0.0;
        self.buf.clear();
        self.buf.push([0; WORDS]);
    }

    #[inline]
    pub fn on(&self) -> bool { self.r2 > 0.0 }

    /// is (x, z) in the window?
    #[inline]
    pub fn near(&self, x: f64, z: f64) -> bool {
        let (dx, dz) = ((x - self.cx) as f32, (z - self.cz) as f32);
        dx * dx + dz * dz < self.r2
    }

    /// time goes by for what waits (a writer that takes several steps to a list)
    #[inline]
    pub fn pass(&mut self, dt: f32) {
        if self.buf.len() > 1 {
            self.now += dt;
        }
    }

    /// one record, at (x, z) in the world; its own x and z are filled in here, its `t` is seconds from this moment (0:
    /// now). Nothing outside the window.
    pub fn push(&mut self, x: f64, z: f64, mut t: Touch) {
        if !self.on() || !self.near(x, z) {
            return;
        }
        if self.buf.len() > self.cap {
            self.lost += 1;
            return;
        }
        t.x = (x - self.ox) as f32;
        t.z = (z - self.oz) as f32;
        t.t += self.now;
        self.buf.push(t.words());
    }

    /// how many records wait
    #[inline]
    pub fn n(&self) -> usize { self.buf.len().saturating_sub(1) }

    /// The list as it is sent: the header and the records, as bytes from the pointer given (`(n + 1) * 32`; 0 records:
    /// nothing to send). Good until the next `clear`, `push` or `window`.
    pub fn sheet(&mut self) -> (*const u32, usize) {
        let n = self.n();
        if n > 0 {
            // (each one's time from the list's sending, not its beginning)
            let now = std::mem::replace(&mut self.now, 0.0);
            if now > 0.0 {
                for w in &mut self.buf[1..] {
                    w[3] = (f32::from_bits(w[3]) - now).to_bits();
                }
            }
            self.buf[0] = head(self.ox, self.oz, n as u32, self.lost, self.who);
        }
        (self.buf.as_ptr() as *const u32, n)
    }

    /// sent: a new list
    pub fn clear(&mut self) {
        if self.on() {
            self.begin();
        }
    }

    /// what waits, for a native check
    pub fn list(&self) -> Vec<(f64, f64, Touch)> {
        self.buf.iter().skip(1).map(|w| { let t = Touch::read(w); (self.ox + t.x as f64, self.oz + t.z as f64, t) }).collect()
    }
}

/// What one foot last did, for a writer that looks at it every step: down or not, and where it last marked the ground.
#[derive(Clone, Copy, Debug, Default)]
pub struct Sole {
    pub down: bool,
    marked: bool,
    x: f64,
    z: f64,
    dir: f32,
    /// where it was at the last look, and for how long it has been coming down to its place (s; under 0: it has marked)
    px: f64,
    pz: f64,
    lands: f32,
    /// for how long it has been off the ground (s)
    up: f32,
}

/// what a look at a foot found (Sole::look)
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Step {
    None,
    /// put down here (or turned on the spot)
    Down,
    /// slid here from where it last marked: how far, and which way
    Slid(f32, f32),
}

/// a foot put down again within this of its last mark (m), turned by less than TWIST (rad) and off the ground for less
/// than HOP (s: a weight shifted, not a jump), marks nothing new
const SAME: f64 = 0.03;
const TWIST: f32 = 0.3;
const HOP: f32 = 0.25;
/// a foot that is down marks a slide each time it has gone this far (m), and where it comes to rest (slower than this, m/s)
/// if that is not where it last marked
const SLIDE: f64 = 0.05;
const REST: f64 = 0.03;
/// a foot that lands rolls on from its heel for a moment: it marks once it goes slower than this (m/s), or after this
/// long (s) if it never does
const SETTLED: f64 = 0.35;
const LANDS: f32 = 0.07;

impl Sole {
    /// The foot at (x, z) pointing `dir`, down or not, `dt` after the last look. A step in place (a body that shifts its
    /// weight) marks once.
    #[inline]
    pub fn look(&mut self, down: bool, x: f64, z: f64, dir: f32, dt: f32) -> Step {
        let was = std::mem::replace(&mut self.down, down);
        let (mx, mz) = (x - std::mem::replace(&mut self.px, x), z - std::mem::replace(&mut self.pz, z));
        if !down {
            self.up += dt;
            return Step::None;
        }
        if !was {
            self.lands = 0.0;
        }
        if self.lands >= 0.0 {
            self.lands += dt;
            let v = SETTLED * dt as f64;
            if mx * mx + mz * mz > v * v && self.lands < LANDS {
                return Step::None;
            }
        }
        let was = self.lands < 0.0;
        self.lands = -1.0;
        let up = std::mem::replace(&mut self.up, 0.0);
        let (dx, dz) = (x - self.x, z - self.z);
        let d2 = dx * dx + dz * dz;
        let turned = wrap(dir - self.dir).abs() > TWIST;
        let out = if !was || !self.marked {
            if self.marked && d2 < SAME * SAME && !turned && up < HOP { return Step::None; }
            Step::Down
        } else if d2 > SLIDE * SLIDE || (d2 > SAME * SAME && mx * mx + mz * mz < (REST * dt as f64).powi(2)) {
            Step::Slid(d2.sqrt() as f32, dx.atan2(dz) as f32)
        } else if turned {
            Step::Down
        } else {
            return Step::None;
        };
        (self.marked, self.x, self.z, self.dir) = (true, x, z, dir);
        out
    }

    pub fn marked(&self) -> bool { self.marked }

    /// gone (its owner taken away, seated, in the air for good): the next time it is down is a new mark
    pub fn lift(&mut self) {
        *self = Sole::default();
    }
}

/// What one tyre last marked: a record each time it has rolled a stretch, turned or changed its load enough.
#[derive(Clone, Copy, Debug, Default)]
pub struct Track {
    on: bool,
    x: f64,
    z: f64,
    /// the way it went over its last stretch
    dir: f32,
    slid: bool,
}

/// a stretch of track is at most this long (m), and this short before a turn ends it, and the turn that does (rad)
const RUN_M: f64 = 0.30;
const BIT_M: f64 = 0.06;
const BEND: f32 = 0.06;

impl Track {
    /// The tyre stands at (x, z), sliding or not. `Some((length, way))`: the stretch from its last mark to here; the
    /// first contact is a mark with no length. A stretch is straight, so a turn is short ones; standing still is none.
    #[inline]
    pub fn roll(&mut self, x: f64, z: f64, slid: bool) -> Option<(f32, f32)> {
        if !self.on {
            *self = Track { on: true, x, z, dir: f32::NAN, slid };
            return Some((0.0, 0.0));
        }
        let (dx, dz) = (x - self.x, z - self.z);
        let d2 = dx * dx + dz * dz;
        if d2 < BIT_M * BIT_M {
            return None;
        }
        let dir = dx.atan2(dz) as f32;
        // (a new track's first stretch is as long as any; NaN compares false)
        let bent = wrap(dir - self.dir).abs() > BEND;
        if d2 < RUN_M * RUN_M && !bent && slid == self.slid {
            return None;
        }
        // (a jump: put somewhere else, not rolled there)
        if d2 > 9.0 {
            *self = Track { on: true, x, z, dir: f32::NAN, slid };
            return Some((0.0, 0.0));
        }
        *self = Track { on: true, x, z, dir, slid };
        Some((d2.sqrt() as f32, dir))
    }
    /// off the ground: the next contact begins a new track
    pub fn lift(&mut self) {
        self.on = false;
    }
}

/// an angle in -pi .. pi
#[inline]
pub fn wrap(a: f32) -> f32 {
    let t = std::f32::consts::TAU;
    a - t * (a / t).round_ties_even()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn thirty_two_bytes_there_and_back() {
        assert_eq!(std::mem::size_of::<Touch>(), 32);
        let t = Touch { x: 1.5, z: -2.25, y: 3.0, t: -0.01, dir: 1.0, kind: kind(PAW, 0.09, LEFT | HIND, BARE, 300), press: 40.0, len: 0.5 };
        assert_eq!(Touch::read(&t.words()), t);
        assert_eq!((t.what(), t.flags(), t.shape(), t.whose()), (PAW, LEFT | HIND, BARE, 44));
        assert!((t.size() - 0.09).abs() < 1e-6);
        assert_eq!(kind(WHEEL, 9.0, 0, 0, 0) >> 8 & 255, 255);
    }

    #[test]
    fn off_holds_nothing_and_writes_nothing() {
        let mut w = Writer::new(BY_GAME);
        w.push(0.0, 0.0, Touch::default());
        assert_eq!((w.n(), w.buf.capacity()), (0, 0));
        assert_eq!(w.sheet().1, 0);
        w.window(10.0, 0.0, 5.0, 4);
        w.push(10.0, 1.0, Touch::default());
        assert_eq!(w.n(), 1);
        w.window(10.0, 0.0, 0.0, 4);
        assert_eq!((w.n(), w.buf.capacity(), w.on()), (0, 0, false));
    }

    #[test]
    fn far_from_the_origin_to_a_tenth_of_a_millimetre() {
        let mut w = Writer::new(BY_GAME);
        let (x, z) = (8123.45678, 9876.54321);
        w.window(8100.4, 9900.2, 60.0, 4);
        w.push(x, z, Touch::default());
        w.push(x + 60.0, z, Touch::default());
        let (p, n) = w.sheet();
        assert_eq!(n, 1);
        let h = unsafe { *(p as *const [u32; WORDS]) };
        assert_eq!(read_head(&h), (8100.0, 9900.0, 1, 0, BY_GAME));
        let l = w.list();
        assert!((l[0].0 - x).abs() < 1e-4 && (l[0].1 - z).abs() < 1e-4);
    }

    #[test]
    fn full_counts_what_it_drops_and_never_grows() {
        let mut w = Writer::new(BY_GAME);
        w.window(0.0, 0.0, 5.0, 3);
        let cap = w.buf.capacity();
        for _ in 0..10 { w.push(0.0, 0.0, Touch::default()); }
        assert_eq!((w.n(), w.lost, w.buf.capacity()), (3, 7, cap));
        w.clear();
        assert_eq!((w.n(), w.lost), (0, 0));
        // (the origin follows the window only between two lists)
        w.push(1.0, 0.0, Touch::default());
        w.window(4.0, 0.0, 5.0, 3);
        w.push(1.0, 0.0, Touch::default());
        let l = w.list();
        assert_eq!((l[0].0, l[1].0), (1.0, 1.0));
    }

    #[test]
    fn times_are_from_the_sending() {
        let mut w = Writer::new(BY_GAME);
        w.window(0.0, 0.0, 5.0, 8);
        w.pass(1.0);
        w.push(0.0, 0.0, Touch::default());
        w.pass(0.25);
        w.push(0.0, 0.0, Touch { t: 0.125, ..Touch::default() });
        w.pass(0.25);
        w.sheet();
        w.sheet();
        let l = w.list();
        assert_eq!((l[0].2.t, l[1].2.t), (-0.5, -0.125));
    }

    #[test]
    fn a_foot_marks_once_where_it_stands() {
        let mut s = Sole::default();
        assert_eq!(s.look(true, 0.0, 0.0, 0.0, 0.01), Step::Down);
        for k in 0..50 { assert_eq!(s.look(true, k as f64 * 5e-4, 0.0, 0.0, 0.01), Step::None); }
        assert_eq!(s.look(false, 0.0, 0.1, 0.0, 0.01), Step::None);
        // (put back where it was: nothing new)
        assert_eq!(s.look(true, 0.01, 0.0, 0.0, 0.1), Step::None);
        // (jumped and landed on the same spot: a mark of its own)
        s.look(false, 0.01, 0.0, 0.0, 0.4);
        assert_eq!(s.look(true, 0.01, 0.0, 0.0, 0.1), Step::Down);
        s.look(false, 0.0, 0.6, 0.0, 0.01);
        // (down, but still rolling on: it marks where it comes to rest)
        assert_eq!(s.look(true, 0.0, 0.68, 0.0, 0.01), Step::None);
        assert_eq!(s.look(true, 0.0, 0.699, 0.0, 0.01), Step::None);
        assert_eq!(s.look(true, 0.0, 0.7, 0.0, 0.01), Step::Down);
        let Step::Slid(d, a) = s.look(true, 0.0, 0.76, 0.0, 0.01) else { panic!() };
        assert!((d - 0.06).abs() < 1e-5 && a.abs() < 1e-5);
        assert_eq!(s.look(true, 0.0, 0.76, 0.5, 0.01), Step::Down);
    }

    #[test]
    fn a_track_joins_up_and_follows_a_bend() {
        let mut t = Track::default();
        assert_eq!(t.roll(0.0, 0.0, false), Some((0.0, 0.0)));
        // straight on z, a centimetre a step for 3 m: stretches of 30 cm that join
        let (mut n, mut sum) = (0, 0.0);
        for k in 1..=300 { if let Some((l, d)) = t.roll(0.0, k as f64 * 0.01, false) { n += 1; sum += l; assert!(d.abs() < 1e-5); } }
        assert!((9..=10).contains(&n), "{n}");
        assert!((sum - 3.0).abs() < 0.31, "{sum}");
        // round a 3 m circle: no stretch leaves the circle by more than a millimetre or two
        let mut t = Track::default();
        let mut worst = 0.0f64;
        for k in 0..2000 {
            let a = k as f64 * 0.003;
            let p = [3.0 * a.cos(), 3.0 * a.sin()];
            if let Some((l, d)) = t.roll(p[0], p[1], false) {
                if l > 0.0 {
                    let m = [p[0] - 0.5 * l as f64 * (d as f64).sin(), p[1] - 0.5 * l as f64 * (d as f64).cos()];
                    worst = worst.max(3.0 - (m[0] * m[0] + m[1] * m[1]).sqrt());
                }
            }
        }
        assert!(worst < 0.004, "{worst}");
        // lifted and set down, or moved away: a mark with no length
        t.lift();
        assert_eq!(t.roll(5.0, 5.0, false).unwrap().0, 0.0);
        assert_eq!(t.roll(50.0, 5.0, false).unwrap().0, 0.0);
    }
}
