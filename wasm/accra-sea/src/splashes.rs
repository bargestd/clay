//! What is in the air of the splashes (src/render/shore/splash.ts): groups of sixteen drops, crowns and rings, a row of each, as they are
//! drawn. A sheet of them comes in, told by the shore's worker or by the boats (spray.rs); each group takes the first place whose own is
//! down again, so those in the air stand together at a row's beginning and only so many are drawn; and it is said until when any of them
//! is still to be seen: then there is no pass. Also the ground the rain's splashes stand on, its heights as half floats.
use wasm_bindgen::prelude::*;

/// the numbers of a group (splash.ts INST), and which of them is when it was thrown
const INST: usize = 12;
const WHEN: usize = 3;
/// a place with nothing in it: thrown at some time to come
const NEVER: f32 = 1e9;
/// the rain's square: so many places a side, a metre apart, and how wide it is (splash.ts GRID, RAIN)
const GRID: usize = 25;
const RAIN: f64 = 24.0;

/// how long after it was thrown a group of drops has its last one down (s): the most any of its dice can make of it (splash.ts DROP_VS:
/// how late it starts, how much faster it goes up than told, how far down it falls)
fn drops_last(g: &[f32]) -> f64 {
    let [y, high, mut round, mut floor] = [g[1], g[6], g[8], g[9]].map(|v| v as f64);
    // (a boat's: thrown over some time, spray.rs `stretch`)
    let mut span = 0.0;
    if round < 0.0 { (span, round, floor) = ((-round).floor() * 0.01, (-round).fract(), y - crate::spray::UNDER as f64); }
    let (late, more, over) = match g[10] as i32 { 3 => (0.5, 0.0, high), 5 => (0.07, 1.25, 0.0), 7 => (0.09, 1.1, round), 9 => (0.06, 1.3, 0.0), _ => (0.1, 1.1, 0.0) };
    let up = more * (19.62 * high.max(0.0)).sqrt();
    span + late + (up + (up * up + 19.62 * ((y - floor).max(0.0) + over + 0.05)).sqrt()) / 9.81 + 0.02
}
/// a crown (CROWN_VS T and q), a ring (RING_VS)
fn crown_lasts(g: &[f32]) -> f64 { 1.1 * 1.7 * (2.0 * g[6].max(0.0) as f64 / 9.81).sqrt() + 0.02 }
fn ring_lasts(g: &[f32]) -> f64 { 1.6 * g[7] as f64 + 0.02 }

/// one kind of them: its numbers as they are drawn, and when each is down
#[derive(Default)]
struct Row {
    all: Vec<f32>,
    down: Vec<f64>,
    /// the how manieth each was that was put here
    turn: Vec<u32>,
    next: u32,
    /// how many from the beginning hold all there is in the air
    live: usize,
}
impl Row {
    fn new(most: usize) -> Row { let mut r = Row { all: vec![0.0; most * INST], down: vec![0.0; most], turn: vec![0; most], next: 0, live: 0 }; r.clear(); r }
    fn clear(&mut self) {
        for g in self.all.chunks_exact_mut(INST) { g[WHEN] = NEVER; }
        self.down.fill(f64::NEG_INFINITY);
        self.next = 0;
        self.live = 0;
    }
    /// `from`: groups just told, their times by the row's clock, `now` by the same one
    fn put(&mut self, from: &[f32], now: f64, lasts: fn(&[f32]) -> f64) {
        let most = self.down.len();
        if most == 0 { return; }
        // (one told for long after now was told by a clock that has been set back since)
        let free = |down: f64, when: f32| down <= now || when as f64 > now + 30.0;
        let (n, mut at) = (from.len() / INST, 0);
        for g in from.chunks_exact(INST).skip(n.saturating_sub(most)) {
            while at < most && !free(self.down[at], self.all[at * INST + WHEN]) { at += 1; }
            // (none: the one that was told first gives way)
            let k = if at < most { at } else { (0..most).min_by_key(|k| self.turn[*k]).unwrap() };
            self.next += 1;
            self.turn[k] = self.next;
            self.all[k * INST..(k + 1) * INST].copy_from_slice(g);
            self.down[k] = g[WHEN] as f64 + lasts(g);
        }
        self.live = 0;
        for k in 0..most {
            if free(self.down[k], self.all[k * INST + WHEN]) { self.all[k * INST + WHEN] = NEVER; } else { self.live = k + 1; }
        }
    }
    fn until(&self) -> f64 { self.down[..self.live].iter().copied().fold(f64::NEG_INFINITY, f64::max) }
}

/// a number as a half float, cut off and not rounded, as three.js' DataUtils.toHalfFloat has it
pub fn half(v: f64) -> u16 {
    if v.is_nan() { return 0x7e00; }
    let f = (v.clamp(-65504.0, 65504.0) as f32).to_bits();
    let (sign, e, m) = ((f >> 16 & 0x8000) as u16, (f >> 23 & 0xff) as i32 - 127, f & 0x7f_ffff);
    match e {
        ..=-28 => sign,
        -27..=-15 => ((0x400u32 >> (-e - 14)) + (m >> (-e - 1))) as u16 | sign,
        _ => ((((e + 15) as u32) << 10) + (m >> 13)) as u16 | sign,
    }
}

#[wasm_bindgen]
pub struct SplashRows {
    /// drops, crowns, rings
    rows: [Row; 3],
    /// a sheet as it was told
    told: Vec<f32>,
    /// places the waves are to be asked at: x, z, and the answer; and which of the sheet's groups go by which
    spots: Vec<f32>,
    by: Vec<(u32, u32)>,
    xy: Vec<f64>,
    ground: Vec<f64>,
    high: Vec<u16>,
}
#[wasm_bindgen]
impl SplashRows {
    /// so many groups of drops, crowns and rings at once
    #[wasm_bindgen(constructor)]
    pub fn new(drops: usize, crowns: usize, rings: usize) -> SplashRows {
        SplashRows { rows: [Row::new(drops), Row::new(crowns), Row::new(rings)], told: Vec::new(), spots: Vec::new(), by: Vec::new(), xy: vec![0.0; GRID * GRID * 2], ground: vec![0.0; GRID * GRID], high: vec![0; GRID * GRID] }
    }
    pub fn clear(&mut self) { for r in &mut self.rows { r.clear(); } }
    /// room for a sheet of `n` groups, for the page to write it in
    pub fn stage(&mut self, n: usize) -> *mut f32 { self.told.resize(n * INST, 0.0); self.told.as_mut_ptr() }
    /// one that lies in this memory already (the boats': BoatRuns.spray_ptr)
    #[allow(clippy::not_unsafe_ptr_arg_deref)]
    pub fn take(&mut self, from: *const f32, n: usize) {
        self.told.clear();
        // (the pointer and the count are what the spray's own call gave the page just before)
        self.told.extend_from_slice(unsafe { std::slice::from_raw_parts(from, n * INST) });
    }
    /// the first `n` groups that stand on the sea's level, `tide`: out past the wash there is a wave there, and it is asked for at so many
    /// places (`spots_ptr`: x, z from the sheet's own place, and room for its height)
    pub fn spots(&mut self, n: usize, tide: f64) -> usize {
        self.spots.clear();
        self.by.clear();
        let (mut x, mut z) = (f32::NAN, f32::NAN);
        for (k, g) in self.told.chunks_exact(INST).take(n).enumerate() {
            if (g[1] as f64 - tide).abs() > 0.004 { continue; }
            if g[0] != x || g[2] != z { (x, z) = (g[0], g[2]); self.spots.extend([x, z, f32::NAN]); }
            self.by.push((k as u32, self.spots.len() as u32 / 3 - 1));
        }
        self.spots.len() / 3
    }
    pub fn spots_ptr(&mut self) -> *mut f32 { self.spots.as_mut_ptr() }
    /// up on those waves
    pub fn raise(&mut self) {
        for (k, s) in &self.by { let up = self.spots[*s as usize * 3 + 2]; if up.is_finite() { self.told[*k as usize * INST + 1] = up; } }
    }
    /// the sheet into the rows: so many groups of drops, then crowns, then rings; its times less `epoch`, to keep a float's milliseconds;
    /// `now` by the clock it was told by
    pub fn lay(&mut self, drops: usize, crowns: usize, rings: usize, epoch: f64, now: f64) {
        let mut at = 0;
        for ((r, n), lasts) in self.rows.iter_mut().zip([drops, crowns, rings]).zip([drops_last, crown_lasts, ring_lasts] as [fn(&[f32]) -> f64; 3]) {
            let those = &mut self.told[at * INST..(at + n) * INST];
            at += n;
            for g in those.chunks_exact_mut(INST) { g[WHEN] = (g[WHEN] as f64 - epoch) as f32; }
            if n > 0 { r.put(those, now - epoch, lasts); }
        }
    }
    pub fn row_ptr(&self, row: usize) -> *const f32 { self.rows[row].all.as_ptr() }
    /// how many of a row are to be drawn
    pub fn live(&self, row: usize) -> usize { self.rows[row].live }
    /// when the last of them is down (by the sheets' clock less its epoch)
    pub fn until(&self) -> f64 { self.rows.iter().map(Row::until).fold(f64::NEG_INFINITY, f64::max) }

    /// the places of the rain's square about (x, z): x, y (north) each
    pub fn rain_places(&mut self, x: f64, z: f64) -> *const f64 {
        for (k, p) in self.xy.chunks_exact_mut(2).enumerate() { p.copy_from_slice(&[x + (k % GRID) as f64 - RAIN / 2.0, -(z + (k / GRID) as f64 - RAIN / 2.0)]); }
        self.xy.as_ptr()
    }
    /// where the page writes how high the ground is there
    pub fn rain_ground(&mut self) -> *mut f64 { self.ground.as_mut_ptr() }
    /// and what the rain falls on, over `y`: the ground or the sea on it; none where that is deeper than a shin, as its own surface has the
    /// rain's rings
    pub fn rain_high(&mut self, tide: f64, y: f64) -> *const u16 {
        for (o, h) in self.high.iter_mut().zip(&self.ground) { *o = half(if *h < tide - 0.3 { -100.0 } else if h.is_nan() { *h } else { h.max(tide) - y }); }
        self.high.as_ptr()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn dice(s: &mut u32) -> f32 { *s = s.wrapping_mul(747796405).wrapping_add(2891336453); (*s >> 8) as f32 / 16777216.0 }

    /// no drop of any kind is still to be seen when its group is said to be down (DROP_VS's own sums, with its dice at their ends)
    #[test]
    fn all_are_down() {
        let mut s = 7;
        for how in 0..10 {
            let mut near = f64::INFINITY;
            for _ in 0..4000 {
                let (y, high, round, floor) = (4.0 * dice(&mut s) - 2.0, 0.02 + 3.0 * dice(&mut s) * dice(&mut s), 0.4 * dice(&mut s), 0.8 * dice(&mut s));
                let g = [0.0, y, 0.0, 0.0, 1.0, 0.0, high, 0.02, round, y - floor, how as f32 + 0.5, 0.0];
                let last = drops_last(&g);
                for c in 0..16 {
                    let [hx, hy, hz, hw] = std::array::from_fn(|k| (c >> k & 1) as f64);
                    let (y, high, round, floor) = (y as f64, high as f64, round as f64, (y - floor) as f64);
                    let (mut t, mut up, mut py, mut low) = (last, (19.62 * high).sqrt() * (0.35 + 0.65 * hy), 0.0, y - 0.015);
                    match how {
                        0..=2 => {}
                        3 => { t -= hx * 0.5; py = high * (0.25 + 0.75 * hw); up = 0.0; low = floor - 0.01; }
                        4 => t -= hy * 0.1,
                        5 => { t -= hz * 0.07; up *= 1.25 - 0.4 * hz; }
                        6 => { t -= hy * 0.04; up *= 1.1; }
                        7 => { t -= hx * 0.09; py = (hw - 0.5) * 2.0 * round; up = (19.62 * high).sqrt() * (0.6 + 0.5 * hy); low = floor - 0.01; }
                        8 => { t -= hx * 0.05; up = (19.62 * high).sqrt() * (0.4 + 0.65 * hy); low = floor - 0.04; }
                        _ => { t -= hx * 0.06; up = (19.62 * high).sqrt() * (0.45 + 0.85 * hy); low = floor - 0.02; }
                    }
                    let gone = y + py + up * t - 4.905 * t * t < low || (how == 6 || how > 7) && t * 4.905 / up.max(0.05) >= 1.0;
                    assert!(gone, "{how}: {g:?} after {last}");
                    // (nor is it held long after)
                    let land = (up + (up * up + 19.62 * (y + py - low).max(0.0)).sqrt()) / 9.81 + (last - t);
                    near = near.min(last - land);
                }
            }
            assert!(near < 0.25, "{how}: {near}");
        }
    }
    /// a boat's handful, thrown over some time, is down so much later than one thrown at once
    #[test]
    fn a_boats_are_down() {
        for how in [5.0, 7.0, 8.0, 9.0] {
            let g = |round: f32, floor: f32| [0.0, 1.5, 0.0, 0.0, 1.0, 0.0, 0.7, 0.02, round, floor, how + 0.5, 0.0];
            let (once, over) = (drops_last(&g(0.1, 1.5 - crate::spray::UNDER)), drops_last(&g(-12.1, 8388736.0)));
            assert!((over - once - 0.12).abs() < 1e-4, "{how}: {once} and {over}");
        }
    }
    /// those in the air stay as they are till they are down, at the beginning of the row; with no room the oldest gives way
    #[test]
    fn rows_fill() {
        let mut r = SplashRows::new(8, 0, 2);
        let g = |t: f32, id: f32| [0.0, 1.0, 0.0, t, 1.0, 0.0, 0.5, 0.02, 0.1, 0.9, 7.5, id];
        let put = |r: &mut SplashRows, t: f32, ids: &[f32]| { let a: Vec<f32> = ids.iter().flat_map(|i| g(t, *i)).collect(); r.stage(ids.len()); r.told.copy_from_slice(&a); r.lay(ids.len(), 0, 0, 100.0, t as f64); };
        put(&mut r, 100.0, &[1.0, 2.0, 3.0]);
        assert_eq!((r.live(0), r.live(1), r.live(2)), (3, 0, 0));
        assert_eq!((r.rows[0].all[3], r.rows[0].all[11], r.rows[0].all[23]), (0.0, 1.0, 2.0));
        let down = r.until();
        assert!(down > 0.6 && down < 1.1);
        put(&mut r, 100.5, &[4.0]);
        assert_eq!(r.live(0), 4);
        // (the first three are down)
        put(&mut r, 101.2, &[5.0]);
        assert_eq!((r.live(0), r.rows[0].all[11], r.rows[0].all[12 + 3]), (4, 5.0, NEVER));
        put(&mut r, 101.21, &[6.0, 7.0, 8.0, 9.0, 10.0, 11.0]);
        assert_eq!(r.live(0), 8);
        let ids: Vec<f32> = r.rows[0].all.chunks_exact(INST).map(|g| g[11]).collect();
        assert!(ids.contains(&5.0) && !ids.contains(&1.0) && (6..=11).all(|i| ids.contains(&(i as f32))), "{ids:?}");
        r.clear();
        assert!(r.live(0) == 0 && r.until() == f64::NEG_INFINITY);
    }
}
