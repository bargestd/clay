//! The prints and ruts in the sand (Quality.shorePrints; docs/research/sea-shore/03-interaction.md 4.3): what the touches
//! become, kept for as long as a print lasts, and handed to the page as instances to press into the sand's window
//! (src/render/shore/sandWindow.ts), each one once when it is made and again when the window comes back over it.
//!
//! A print is its shape's picture laid on the ground (tools/shore/printbake.py), turned and sized, with how hard it was
//! pressed: how deep that goes, by the sand and the damp there, is the shader's to say. A tyre's is a strip along the way it
//! rolled, its tread running on from the stretch before.
//!
//! Cost: a mark a few tens of nanoseconds when it comes; a strip of the window that comes in, one compare a print kept. A
//! frame in which nothing was touched: nothing.
use crate::touches::Touches;
use accra_touch::{Touch, BODY, FOOT, LEFT, SLID, WHEEL};
use wasm_bindgen::prelude::*;

/// floats an instance (sandWindow.ts reads them as three vec4): x, z, way (rad), press; half its length, half its
/// width, picture (+ 64 its mirror image, + 128 a tyre's; its fraction how much of the print is left), rim; its picture's
/// first and last row (v), the height its sole's own shape has (m), the ground's height there (m)
pub const INST: usize = 12;
/// a shape as the page sets it: picture, length and width over the mark's, depth, rim, how much the sand slumps
const SHAPE: usize = 6;
/// the shapes of what the touches tell of (src/shore/prints.ts PRINT_SHAPES' order): soles 0 to 3, a hoof, a cloven one, a
/// paw, a claw, a smear, a dent, a car's tyre, a quad's, a motorbike's
const HOOF_AT: u32 = 4;
const SMEAR: usize = 8;
const DENT: usize = 9;
const TYRES: u32 = 10;
const PLAIN: usize = 14;
/// a tyre's tread: its picture is one repeat, this many of its widths long; its square this many widths wide
const REPEAT: f32 = 1.6;
/// a print of 55 kPa, a person's weight at a walk, goes as deep as the sand is soft; others by Bekker's law for sand
/// (03, 4.3), and no more than so much deeper
const WALK: f32 = 55.0;
const MOST: f32 = 2.2;

#[derive(Clone, Copy, Default)]
pub(crate) struct Mark {
    pub x: f32,
    pub z: f32,
    y: f32,
    dir: f32,
    press: f32,
    along: f32,
    across: f32,
    code: f32,
    rim: f32,
    v0: f32,
    v1: f32,
    sole: f32,
    /// when it was made (s, the worker's clock; a track's, which never ages: when the wash took it, 0 never) and how much of it is left
    pub born: f32,
    pub keep: f32,
}

/// a wheel's last stretch: whose, where it ended, its tread's place there
#[derive(Clone, Copy, Default)]
pub(crate) struct Rolled { whose: u32, x: f32, z: f32, v: f32 }

#[derive(Default)]
pub struct Prints {
    ring: Vec<Mark>,
    all: usize,
    /// of `all`, those the page has been given
    given: usize,
    /// each picture's square over its mark's length (along, across), then the shapes
    squares: Vec<f32>,
    shapes: Vec<f32>,
    rolled: Vec<Rolled>,
    roll: usize,
    /// how long a print lasts (s)
    life: f32,
    out: Vec<f32>,
    /// the tracks laid by hand (lines.rs), and how many of the last answer were theirs
    still: Vec<Mark>,
    theirs: usize,
}

/// how much of a print is left after `age` seconds: a twelfth of it at the end of its life
#[inline]
pub fn left(age: f32, life: f32) -> f32 { (-2.5 * age.max(0.0) / life).exp() }

/// how much of a track laid by hand has come back since the wash took it (`since` s ago; `when` 0: it never did): all of
/// it in about ten minutes, as if walked again
#[inline]
pub fn back(since: f32, when: f32) -> f32 {
    if when <= 0.0 { return 1.0; }
    let t = ((since - 120.0) / 480.0).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// how far a stretch of tyre begins back over the last (m; sandWindow.ts fades it in over that)
pub const RUN_IN: f32 = 0.1;

impl Prints {
    pub fn on(&self) -> bool { !self.ring.is_empty() && !self.shapes.is_empty() }

    fn square(&self, pic: usize) -> (f32, f32) {
        let k = pic.min(self.squares.len() / 2 - 1) * 2;
        (self.squares[k], self.squares[k + 1])
    }

    /// what a touch leaves: `t` with its place about the ring's origin and its time on the worker's clock
    pub fn put(&mut self, t: &Touch) {
        if let Some(m) = self.mark(t, None) { self.add(m); }
    }
    /// the tracks laid by hand, in place of those there were
    pub(crate) fn keep_still(&mut self, all: Vec<Mark>) { self.still = all; }
    /// the prints made in play inside an outline forgotten
    pub(crate) fn drop_in(&mut self, ring: &[[f32; 2]]) {
        let Some(last) = ring.last() else { return };
        for m in &mut self.ring {
            let (mut on, mut b) = (false, last);
            for a in ring {
                if (a[1] > m.z) != (b[1] > m.z) && m.x < a[0] + (m.z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) { on = !on; }
                b = a;
            }
            if on { m.keep = 0.0; }
        }
    }
    /// the prints that still show, those the page has been given; and the tracks'
    pub(crate) fn kept(&mut self) -> impl Iterator<Item = &mut Mark> { self.ring.iter_mut().filter(|m| m.keep >= 0.05) }
    pub(crate) fn laid(&mut self) -> impl Iterator<Item = &mut Mark> { self.still.iter_mut() }
    pub(crate) fn stills(&self) -> usize { self.still.len() }
    /// the wheels' last places put by while tracks are laid with wheels of their own, and back
    pub(crate) fn lift_wheels(&mut self) -> Vec<Rolled> { std::mem::take(&mut self.rolled) }
    pub(crate) fn put_wheels(&mut self, r: Vec<Rolled>) { self.rolled = r; self.roll = 0; }

    /// the mark of a touch, of the shape `own` if one is given
    pub(crate) fn mark(&mut self, t: &Touch, own: Option<usize>) -> Option<Mark> {
        let (what, size, flags) = (t.what(), t.size().max(0.02), t.flags());
        let id = match what {
            FOOT if t.len > 0.04 => SMEAR,
            FOOT => t.shape().min(3) as usize,
            2..=5 if t.len > 0.04 => SMEAR,
            2..=5 => (HOOF_AT + what - 2) as usize,
            WHEEL => (TYRES + t.shape().min(2)) as usize,
            BODY => DENT,
            _ => return None,
        };
        // (a shape that is gone: a plain dent)
        let id = own.map_or(id, |k| if (k + 1) * SHAPE <= self.shapes.len() { k } else { PLAIN });
        if what == WHEEL && t.len <= 0.0 { return None; }
        let s = self.shapes.get(id * SHAPE..id * SHAPE + SHAPE)?;
        let s: [f32; SHAPE] = s.try_into().unwrap();
        let pic = s[0] as usize;
        let (sq_l, sq_w) = self.square(pic);
        let (long, wide) = (size * s[1], size * s[2]);
        let mut m = Mark { x: t.x, z: t.z, y: t.y, dir: t.dir, press: ((t.press / WALK).max(0.02).powf(0.91)).min(MOST) * s[3], code: pic as f32, born: t.t, keep: 1.0, ..Mark::default() };
        if what == WHEEL {
            let v0 = self.tread(t, long);
            // (it runs on a little under the next one, and begins RUN_IN back over the last, where the stamp fades it in: no
            // gap in a bend, no step where the load changed)
            let bit = 0.012;
            let mid = (t.len + RUN_IN - bit) * 0.5;
            m.x -= t.dir.sin() * mid;
            m.z -= t.dir.cos() * mid;
            m.along = (t.len + RUN_IN + bit) * 0.5;
            m.across = wide * sq_w * 0.5;
            let per = 1.0 / (REPEAT * long);
            (m.v0, m.v1) = (v0 - RUN_IN * per, v0 + (t.len + bit) * per);
            m.sole = 0.02;
            m.code += 128.0;
            // (a rut throws up its whole width in two low banks; what a turning tyre slides piles higher)
            m.rim = s[4] * if flags & SLID != 0 { 0.6 } else { 0.4 };
        } else if id == SMEAR {
            let far = t.len + size * 0.8;
            m.x -= t.dir.sin() * t.len * 0.5;
            m.z -= t.dir.cos() * t.len * 0.5;
            m.along = far * sq_l * 0.5;
            m.across = size * 0.36 * s[2] * sq_w * 0.5;
            m.v1 = 1.0;
            m.press *= 0.6;
            m.rim = s[4] * 0.5;
        } else {
            m.along = long * sq_l * 0.5;
            m.across = wide * sq_w * 0.5;
            m.v1 = 1.0;
            // (a small foot goes in no further than a third of its length, whatever it weighs)
            m.press = m.press.min(size * 100.0 / 3.0 / 3.0);
            m.sole = if what == BODY { 0.0 } else { 0.03 * (size * 5.0).min(1.0) };
            // (what it pushes out, in a ring 3 cm broad: 0.3 of what it took, 03 4.3, over its outline)
            m.rim = s[4] * (0.3 * 0.36 * long * wide / ((long + wide) * 1.6 * 0.03)).min(0.45);
            if flags & LEFT == 0 { m.code += 64.0; }
        }
        Some(m)
    }

    fn add(&mut self, m: Mark) {
        let n = self.ring.len();
        self.ring[self.all & (n - 1)] = m;
        self.all += 1;
    }

    /// where on its tread a wheel's stretch begins: on from the last one that ended there
    fn tread(&mut self, t: &Touch, long: f32) -> f32 {
        let (bx, bz) = (t.x - t.dir.sin() * t.len, t.z - t.dir.cos() * t.len);
        let who = t.kind >> 24 << 8 | t.kind & 255;
        let step = t.len / (REPEAT * long);
        for r in &mut self.rolled {
            if r.whose == who && (r.x - bx).abs() < 0.05 && (r.z - bz).abs() < 0.05 {
                let v = r.v;
                *r = Rolled { whose: who, x: t.x, z: t.z, v: (v + step).fract() };
                return v;
            }
        }
        if self.rolled.len() < 64 { self.rolled.push(Rolled::default()); }
        self.roll = (self.roll + 1) % self.rolled.len();
        self.rolled[self.roll] = Rolled { whose: who, x: t.x, z: t.z, v: step.fract() };
        0.0
    }

    pub fn moved(&mut self, dx: f32, dz: f32) {
        for m in self.ring.iter_mut().chain(&mut self.still) { m.x += dx; m.z += dz; }
        for r in &mut self.rolled { r.x += dx; r.z += dz; }
    }

    #[inline]
    fn write(out: &mut Vec<f32>, m: &Mark, k: f32, dx: f32, dz: f32) {
        out.extend_from_slice(&[m.x + dx, m.z + dz, m.dir, m.press, m.along, m.across, m.code + k.clamp(0.0, 1.0) * 0.99, m.rim, m.v0, m.v1, m.sole, m.y]);
    }
}

#[wasm_bindgen]
impl Touches {
    /// prints are kept from now on: the last `most` (a power of two), each `life` seconds; the pictures' squares (two a picture) and
    /// the shapes (SHAPE floats each)
    pub fn prints(&mut self, most: usize, life: f32, squares: &[f32], shapes: &[f32]) {
        let p = &mut self.marks;
        if p.ring.len() != most.next_power_of_two() {
            p.ring = vec![Mark::default(); most.next_power_of_two()];
            (p.all, p.given) = (0, 0);
        }
        p.life = life.max(1.0);
        p.squares = squares.to_vec();
        p.shapes = shapes.to_vec();
    }
    /// the prints made since they were last asked for, `INST` floats each about the ring's origin (`origin`): how many
    pub fn fresh(&mut self) -> usize {
        let p = &mut self.marks;
        p.out.clear();
        let n = p.ring.len();
        if n == 0 { return 0; }
        let from = p.given.max(p.all.saturating_sub(n));
        for k in from..p.all { Prints::write(&mut p.out, &p.ring[k & (n - 1)], 1.0, 0.0, 0.0); }
        p.given = p.all;
        p.out.len() / INST
    }
    /// The prints that reach into the strips of ground given (x0, z0, x1, z1 each, metres about (ox, oz)), oldest first,
    /// as they are at `now`; about (ox, oz). Those still to be given fresh are left out: they come
    pub fn within(&mut self, ox: f64, oz: f64, strips: &[f32], now: f32) -> usize {
        let (dx, dz) = ((self.ox - ox) as f32, (self.oz - oz) as f32);
        let p = &mut self.marks;
        p.out.clear();
        p.theirs = 0;
        let n = p.ring.len();
        if n == 0 { return 0; }
        let hits = |x: f32, z: f32, r: f32| strips.chunks_exact(4).any(|s| x + r > s[0] && z + r > s[1] && x - r < s[2] && z - r < s[3]);
        // (the tracks first: what is trodden now goes over them)
        for m in &p.still {
            let k = m.keep * back(now - m.born, m.born);
            if k < 0.05 || !hits(m.x + dx, m.z + dz, m.along + m.across) { continue; }
            Prints::write(&mut p.out, &Mark { code: m.code + 256.0, ..*m }, k, dx, dz);
        }
        p.theirs = p.out.len() / INST;
        for k in p.all.saturating_sub(n)..p.given {
            let m = &p.ring[k & (n - 1)];
            let k = left(now - m.born, p.life) * m.keep;
            if k < 0.05 { continue; }
            let (x, z, r) = (m.x + dx, m.z + dz, m.along + m.across);
            if hits(x, z, r) {
                Prints::write(&mut p.out, m, k, dx, dz);
            }
        }
        p.out.len() / INST
    }
    /// how many of the last answer (`within`) were the tracks', at its front
    pub fn theirs(&self) -> usize { self.marks.theirs }
    /// where the last answer lies
    pub fn sheet(&self) -> *const f32 { self.marks.out.as_ptr() }
    /// the ring's origin (world m, x and z)
    pub fn origin(&self) -> Vec<f64> { vec![self.ox, self.oz] }
    /// all prints forgotten ("Clear prints")
    pub fn forget(&mut self) { for m in &mut self.marks.ring { m.keep = 0.0; } }
    /// how many prints so far
    pub fn printed(&self) -> usize { self.marks.all }
}

#[cfg(test)]
mod tests {
    use super::*;
    use accra_touch::{kind, Writer, BY_GAME, HOOF};

    fn made() -> Touches {
        let mut t = Touches::new(64);
        let sq: Vec<f32> = (0..16).flat_map(|k| if (10..13).contains(&k) { [1.6, 1.8] } else { [1.44, 0.72] }).collect();
        let sh: Vec<f32> = (0..16).flat_map(|k| [k as f32, 1.0, 1.0, 1.0, 1.0, 1.0]).collect();
        t.prints(64, 900.0, &sq, &sh);
        t
    }
    fn send(t: &mut Touches, w: &mut Writer, now: f32) {
        let (p, n) = w.sheet();
        let r = t.room(n + 1);
        unsafe { std::ptr::copy_nonoverlapping(p, r, (n + 1) * 8) };
        t.take(now);
        w.clear();
    }

    #[test]
    fn feet_come_once_and_come_back() {
        let (mut t, mut w) = (made(), Writer::new(BY_GAME));
        w.window(9000.0, 5300.0, 30.0, 64);
        for k in 0..10 {
            let f = Touch { t: 0.0, dir: 0.5, kind: kind(FOOT, 0.28, if k & 1 == 0 { LEFT } else { 0 }, 0, 1), press: 55.0, ..Touch::default() };
            w.push(9000.0 + k as f64 * 0.7, 5300.0, f);
        }
        w.push(9001.0, 5302.0, Touch { kind: kind(HOOF, 0.13, 0, 0, 2), press: 150.0, ..Touch::default() });
        send(&mut t, &mut w, 100.0);
        assert_eq!(t.fresh(), 11);
        let a = t.marks.out.clone();
        assert_eq!(t.fresh(), 0);
        // the first foot, a left one: its press 1, its quad 1.44 of its length; the second is its mirror image
        assert!((a[3] - 1.0).abs() < 1e-3 && (a[4] - 0.28 * 0.72).abs() < 1e-3 && a[6] == 0.99 && a[INST + 6].floor() == 64.0);
        assert_eq!(a[10 * INST + 6].floor(), 64.0 + 4.0);
        // a strip over the third and fourth feet alone, a little later and a long time later
        let n = t.within(9000.0, 5300.0, &[1.3, -0.5, 2.2, 0.5], 101.0);
        assert_eq!(n, 2);
        assert!((t.marks.out[0] - 1.4).abs() < 1e-3 && (t.marks.out[6].fract() - 0.99).abs() < 0.01);
        assert_eq!(t.within(9000.0, 5300.0, &[1.3, -0.5, 2.2, 0.5], 550.0), 2);
        assert!((t.marks.out[6].fract() / 0.99 - (-1.25f32).exp()).abs() < 0.01);
        assert_eq!(t.within(9000.0, 5300.0, &[1.3, -0.5, 2.2, 0.5], 2400.0), 0);
        t.forget();
        assert_eq!(t.within(9000.0, 5300.0, &[-9.0, -9.0, 9.0, 9.0], 101.0), 0);
    }

    #[test]
    fn a_tread_runs_on() {
        let (mut t, mut w) = (made(), Writer::new(BY_GAME));
        w.window(0.0, 0.0, 30.0, 64);
        let (mut x, mut z, mut d) = (0.0f64, 0.0f64, 0.0f32);
        for _ in 0..12 {
            x += d.sin() as f64 * 0.3;
            z += d.cos() as f64 * 0.3;
            for m in 0..2 {
                let (ox, oz) = (d.cos() as f64 * m as f64, -d.sin() as f64 * m as f64);
                w.push(x + ox, z + oz, Touch { dir: d, kind: kind(WHEEL, 0.2, 0, 1, 130), press: 90.0, len: 0.3, ..Touch::default() });
            }
            d += 0.02;
        }
        send(&mut t, &mut w, 1.0);
        assert_eq!(t.fresh(), 24);
        let a = &t.marks.out;
        for k in 2..24 {
            // (0.3 m of a tread that repeats every 0.32: each stretch begins where the one before it ended)
            let (v0, v1) = (a[k * INST + 8] + RUN_IN / 0.32, a[(k - 2) * INST + 9] - 0.0375);
            let gap = (v0 - v1).rem_euclid(1.0);
            assert!(gap.min(1.0 - gap) < 1e-3, "{k}: {v0} {v1}");
            assert_eq!(a[k * INST + 6].floor(), 128.0 + 11.0);
        }
    }
}
