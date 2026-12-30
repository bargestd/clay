//! A driven train as a row of numbers, and back: what a saved game holds of it (29 Dec 2026). Every field that a step reads is in `Drive::kept`, so a
//! train read back goes on as if it had never been put away (test `goes_on_the_same`). A row from another build, or a broken one, is refused whole.
use crate::doors::Doors;
use crate::drive::{ctl, Drive, RANGE};

/// goes up when what is kept changes its shape
const VERSION: f64 = 2.0;
trait Num { fn out(&self, o: &mut Vec<f64>); fn back(&mut self, i: &mut std::slice::Iter<f64>); }
macro_rules! plain { ($($t:ty),*) => { $(impl Num for $t { fn out(&self, o: &mut Vec<f64>) { o.push(*self as f64); } fn back(&mut self, i: &mut std::slice::Iter<f64>) { if let Some(x) = i.next() { *self = *x as $t; } } })* } }
plain!(f32, f64, u32, usize);
impl Num for bool { fn out(&self, o: &mut Vec<f64>) { o.push(*self as u32 as f64); } fn back(&mut self, i: &mut std::slice::Iter<f64>) { if let Some(x) = i.next() { *self = *x != 0.0; } } }
impl<T: Num, const N: usize> Num for [T; N] { fn out(&self, o: &mut Vec<f64>) { for x in self { x.out(o); } } fn back(&mut self, i: &mut std::slice::Iter<f64>) { for x in self { x.back(i); } } }
impl Num for Doors { fn out(&self, o: &mut Vec<f64>) { self.open.out(o); self.want.out(o); } fn back(&mut self, i: &mut std::slice::Iter<f64>) { self.open.back(i); self.want.back(i); } }

macro_rules! kept { ($($f:ident),* $(,)?) => { impl Drive {
    /// the whole of it but its line (the page gives that again) and what helps (the player's choice, not the train's)
    pub fn save(&self) -> Vec<f64> { let mut o = vec![VERSION]; $(self.$f.out(&mut o);)* o }
    /// put back as saved; false, and nothing changed, if the row is not one of these
    pub fn load(&mut self, row: &[f64]) -> bool {
        // (the last stop's error is no number until there has been one: it is the row's last)
        if row.first() != Some(&VERSION) || row.len() != self.save().len() || row[..row.len() - 1].iter().any(|x| !x.is_finite()) { return false; }
        let i = &mut row[1..].iter(); $(self.$f.back(i);)*
        for (c, r) in self.c.iter_mut().chain(self.was.iter_mut()).zip(RANGE.iter().cycle()) { *c = c.clamp(r[0], r[1]); }
        self.gear = self.gear.clamp(1, 6); self.cab &= 1; self.events = 0; self.c[ctl::REVERSER] = self.c[ctl::REVERSER].round();
        true
    }
} } }
kept!(s, v, a, cab, c, was, people, engine, crank, stopped, rpm, gear, dip, pull, force, main, pumping, pipe, ask, cyl, ret, brake, park_on, park, holding, mag, wheel, slip, slide, door, open, shut_t, doors,
    alert, warn, tripped, guard, clock, fuel, heat, next, late, stood, wipe, turned, ran, dwell, served, allowed, wanted, off, tip, err);

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drive::{help, Line};
    fn made() -> Drive { let mut d = Drive::new(); let z: Vec<f32> = (0..600).map(|i| (i as f32 / 40.0).sin() * 6.0).collect(); let n = z.len(); d.line = Line::new(-2600.0, 10.0, &z, &vec![0.0; n], &vec![90.0; n], &[-2350.0, -900.0, 830.0], &[0.0; 3]); d.stand(-2350.0, 0); d.help = help::GRIP | help::READY; d }
    #[test]
    fn goes_on_the_same() {
        // (put away at sixty odd moments of a drive with doors, gears, brakes and a vigilance trip, and taken out in a new train)
        let mut d = made(); let play = |d: &mut Drive, k: usize| { d.c[ctl::POWER] = match k % 11 { 0..=5 => 1.0, 6 | 7 => 0.0, _ => -0.8 }; d.c[ctl::DOOR_L] = (k % 11 == 10) as u32 as f32; d.c[ctl::HORN_HI] = (k % 4 == 1) as u32 as f32; for _ in 0..500 { d.step(); } };
        for k in 0..66 {
            let row: Vec<f64> = d.save(); let mut e = made(); assert!(e.load(&row)); e.help = d.help;
            play(&mut d, k); play(&mut e, k);
            assert_eq!(d.save().iter().map(|x| x.to_bits()).collect::<Vec<_>>(), e.save().iter().map(|x| x.to_bits()).collect::<Vec<_>>(), "{k}"); assert_eq!(d.out.map(f32::to_bits), e.out.map(f32::to_bits), "{k}");
        }
        assert!(d.ran > 500.0);
    }
    #[test]
    fn refuses_what_is_not_one() {
        let mut d = made(); let row = d.save(); let was = d.save().iter().map(|x| x.to_bits()).collect::<Vec<_>>();
        let mut nan = row.clone(); nan[3] = f64::NAN; let mut old = row.clone(); old[0] = 0.0;
        for bad in [&row[1..], &[][..], &nan, &old] { assert!(!d.load(bad)); }
        assert_eq!(was, d.save().iter().map(|x| x.to_bits()).collect::<Vec<_>>());
        let mut wild = row.clone(); for x in wild.iter_mut().skip(1) { *x = 1e9; } assert!(d.load(&wild)); d.s = 0.0; d.v = 0.0; for _ in 0..600 { d.step(); }
    }
}
