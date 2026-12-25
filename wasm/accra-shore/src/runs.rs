//! How far up the beach the last waves came, near the camera, and how wet the sand is there yet: what the sand's window
//! holds where it looks, said in a few numbers for the sand past it (src/render/shore/washRibbon.ts, sandGlsl.ts `sdStill`).
//! On the page, from the sea block (docs/research/sea-shore/CONTRACT.md).
//!
//! And the same place by place along the shore, some eighty metres to either side of the eye (`Along`): how wet the sand is there yet, a quarter of a
//! metre at a time up the beach, by the rule the window is wetted by (washRibbon.ts WIPE_FS). With the few numbers alone, one reach for the whole beach,
//! the sand ended wet in an edge round the eye wherever a wave had run farther or less far there than that number (25 Dec 2026).
//!
//! Cost: one call where the block has moved on (32 a second at most): two looks at every fourth column for the numbers; for the places 15,520 floats
//! faded, their edges wetted, and packed as half floats into 42 kB. Nothing is allocated after the first.
use crate::read;
use wasm_bindgen::prelude::*;

/// what wet sand keeps of it falls to a third in so long (s), as sandGlsl.ts `swW`
const DRIES: f64 = 90.0;
/// how fast feet take back the sand the waves have planed, once they come less far (m up the beach a second)
const TRODDEN: f64 = 0.004;
/// no water: a height no beach has
const NONE: f64 = -100.0;
/// the columns this far along the shore from the one nearest the camera are the ones averaged (m)
const ROUND: f64 = 30.0;

/// the places' map: its rows (a column of the block each, 160 at most), its texels a row, and the places up the beach they hold: the first `FROM` m from
/// the tide's waterline, `BIN` m from one to the next (sandGlsl.ts sandReach, terrainMaps.ts REACH). They lie still on the ground, and are handed along it by whole metres as the
/// tide moves: it takes the waterline eight metres down the beach and eight up (Labadi, sea/objects.ts TIDE)
pub const ROWS: usize = 160;
pub const WIDE: usize = 33;
const BINS: usize = (WIDE - 1) * 3 + 1;
const BIN: f64 = 0.25;
const FROM: f64 = -6.0;
/// how far past the water's edge the sand drinks (m), as washRibbon.ts SOAK
const SOAK: f64 = 1.15;
/// a stretch nobody watched: as wet as if the water had stood at its furthest so long ago (s)
const UNSEEN: f64 = 20.0;
/// longer than this between two blocks (s) and waves went by unseen
const GAP: f64 = 2.0;
/// the map holds nowhere (m along its line; the shader still tells twenty metres more from it)
const NOWHERE: f64 = 1e5;

#[inline]
fn smooth(a: f64, b: f64, v: f64) -> f64 { let t = ((v - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// how wet the sand is so many metres past where the water stands, drinking as far as `past` (1 to 0; washRibbon.ts has some noise in it)
#[inline]
fn soaked(beyond: f64, past: f64) -> f64 { if beyond <= 0.0 { 1.0 } else { 1.0 - smooth(0.24, 1.0, 1.4 * beyond / past) } }
/// as a half float (nearer nought than a sixteen-thousandth: nought)
#[inline]
fn half(v: f32) -> u16 {
    let b = v.to_bits();
    let (sign, e) = ((b >> 16) & 0x8000, (b & 0x7fff_ffff) + 0x1000);
    if e < 0x3880_0000 { sign as u16 } else { (sign | ((e - 0x3800_0000) >> 13)) as u16 }
}

/// how wet the sand is along the shore round the eye
struct Along {
    /// the columns' places on the mean waterline (they lie still on the ground), and how many there are
    at: Vec<[f64; 2]>,
    /// how wet, a row of BINS a column: 1 under the water, a third of it left after 90 s; and where on the beach the first of them is (m from the mean waterline)
    wet: Vec<f32>,
    from: f64,
    /// ROWS rows of WIDE texels of four half floats. A row's first is of the straight line below, a metre of it a row: how far the first of the
    /// places up the beach lies from it there (m), which column that is in (less half the rows), and by a metre farther how many metres up the beach and how many columns along it is. The others are the
    /// column's: four places each, the last the next one's first
    told: Vec<u16>,
    /// a straight line along the shore at the eye: a place on it (x, z), its way (x, z; the beach goes up to its left hand, x east and z south: (-z, x)), and from
    /// where to where the map holds along it (m)
    line: [f64; 6],
}

impl Along {
    fn new() -> Along {
        Along { at: Vec::with_capacity(ROWS), wet: vec![0.0; ROWS * BINS], from: NONE, told: vec![0; ROWS * WIDE * 4], line: [0.0, 0.0, 1.0, 0.0, NOWHERE, NOWHERE] }
    }

    /// The columns are handed along the shore with the eye: the sand's wet stays where it lies. Those that come in take the last one's. Whether any was known
    fn settle(&mut self, new: impl Fn(usize) -> [f64; 2], n: usize) -> bool {
        let off = |a: [f64; 2], b: [f64; 2]| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt();
        let known = self.at.len() == n;
        let mut by = 0i64;
        if known && off(new(0), self.at[0]) > 0.05 {
            let pitch = off(new(0), new(1)).max(0.1);
            let (mut best, mut far) = (0i64, f64::INFINITY);
            for k in 0..n {
                let (a, b) = (off(new(0), self.at[k]), off(self.at[0], new(k)));
                if a < far { far = a; best = k as i64; }
                if b < far { far = b; best = -(k as i64); }
            }
            by = if far < 0.6 * pitch { best } else { n as i64 };
        }
        if !known || by.unsigned_abs() as usize >= n { self.wet.fill(0.0); }
        else if by > 0 {
            let k = by as usize * BINS;
            self.wet.copy_within(k..n * BINS, 0);
            for j in n - by as usize..n { self.wet.copy_within((n - by as usize - 1) * BINS..(n - by as usize) * BINS, j * BINS); }
        } else if by < 0 {
            let k = by.unsigned_abs() as usize;
            self.wet.copy_within(0..(n - k) * BINS, k * BINS);
            for j in 0..k { self.wet.copy_within(k * BINS..(k + 1) * BINS, j * BINS); }
        }
        self.at.clear();
        self.at.extend((0..n).map(&new));
        known && (by.unsigned_abs() as usize) < n
    }

    /// The places go with the tide, a whole metre at a time: those left behind lie under water or long dry, those come onto are as wet as the last one seaward, and dry landward
    fn follow(&mut self, up: f64) {
        let to = (up + FROM).round();
        if self.from == NONE { self.from = to; return; }
        if (up + FROM - self.from).abs() < 0.75 { return; }
        let by = ((to - self.from) / BIN).round() as i64;
        let k = (by.unsigned_abs() as usize).min(BINS - 1);
        for row in self.wet.chunks_exact_mut(BINS) {
            if by > 0 { row.copy_within(k.., 0); row[BINS - k..].fill(0.0); } else { row.copy_within(..BINS - k, k); let w = row[k]; row[..k].fill(w); }
        }
        self.from = to;
    }

    /// `up`: how far up the beach the tide has its waterline; `dt`: since the last block
    fn step(&mut self, columns: &[f32], stride: usize, up: f64, dt: f64, x: f64, z: f64) {
        let n = (columns.len() / stride).min(ROWS);
        if n < 2 { self.line[4] = NOWHERE; self.line[5] = NOWHERE; return; }
        self.follow(up);
        let from = self.from;
        let q = |j: usize| &columns[j * stride..j * stride + 8];
        let seen = self.settle(|j| { let c = q(j); [c[0] as f64 - c[2] as f64 * up, c[1] as f64 - c[3] as f64 * up] }, n) && dt < GAP;
        let keep = (-dt / DRIES).exp() as f32;
        for v in &mut self.wet[..n * BINS] { *v *= keep; }
        let place = |i: usize| from + i as f64 * BIN;
        // (from the first place past `top` to the last the sand drinks to)
        let past_of = |top: f64| (((top - from) / BIN).floor() + 1.0).clamp(0.0, BINS as f64) as usize;
        for j in 0..n {
            let c = q(j);
            let (tip, speed, high) = (c[4] as f64 + up, c[5] as f64, c[6] as f64 + up);
            let row = &mut self.wet[j * BINS..(j + 1) * BINS];
            // (nobody saw the last waves: as far as they lately came, some while ago)
            if !seen {
                let (i, was) = (past_of(high), (-UNSEEN / DRIES).exp());
                for v in &mut row[..i] { *v = v.max(was as f32); }
                for (k, v) in row[i..].iter_mut().enumerate() { let w = soaked(place(i + k) - high, SOAK); if w <= 0.0 { break; } *v = v.max((w * was) as f32); }
            }
            // (as washRibbon.ts: as far as it was the last time; after a hitch up to its high mark)
            let top = tip.max(high.min(tip + (((-speed).max(0.0)) * dt.min(0.25) * 1.3).max(if dt >= 0.2 { 3.0 } else { 0.0 })));
            let past = SOAK * (1.0 - smooth(0.05, 0.4, speed)).max(0.2);
            let i = past_of(top);
            row[..i].fill(1.0);
            for (k, v) in row[i..].iter_mut().enumerate() { let w = soaked(place(i + k) - top, past); if w <= 0.0 { break; } *v = v.max(w as f32); }
        }
        self.pack(columns, stride, up, n);
        self.lay(columns, stride, n, x, z);
    }

    fn pack(&mut self, columns: &[f32], stride: usize, up: f64, n: usize) {
        let mut row = [0.0f32; BINS];
        for j in 0..n {
            // (as far as the waves mostly come it never dries: the numbers' own 0.76, sandGlsl.ts sandWashed)
            let high = columns[j * stride + 6] as f64 + up;
            for (i, (o, w)) in row.iter_mut().zip(&self.wet[j * BINS..(j + 1) * BINS]).enumerate() {
                let s = (((self.from + i as f64 * BIN - high) as f32 + 0.6) / 1.5).clamp(0.0, 1.0);
                *o = w.max(0.8 * (1.0 - s * s * (3.0 - 2.0 * s)));
            }
            // (past the last of them nothing is wet)
            row[BINS - 1] = 0.0;
            for (k, t) in self.told[(j * WIDE + 1) * 4..(j + 1) * WIDE * 4].chunks_exact_mut(4).enumerate() {
                for (t, v) in t.iter_mut().zip(&row[k * 3..k * 3 + 4]) { *t = half(*v); }
            }
        }
    }

    /// the straight line at the eye, and what lies where along it
    fn lay(&mut self, columns: &[f32], stride: usize, n: usize, x: f64, z: f64) {
        let (at, normal) = (&self.at, |j: usize| [columns[j * stride + 2] as f64, columns[j * stride + 3] as f64]);
        let far = |j: usize| (at[j][0] - x).powi(2) + (at[j][1] - z).powi(2);
        let mid = (0..n).step_by(4).fold(0, |b, j| if far(j) < far(b) { j } else { b });
        let (a, b) = (at[mid.saturating_sub(12)], at[(mid + 12).min(n - 1)]);
        let long = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt().max(1e-6);
        let mut t = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
        let m = normal(mid);
        if -t[1] * m[0] + t[0] * m[1] < 0.0 { t = [-t[0], -t[1]]; }
        let c = at[mid];
        let on = |j: usize| { let d = [at[j][0] - c[0], at[j][1] - c[1]]; (d[0] * t[0] + d[1] * t[1], -d[0] * t[1] + d[1] * t[0]) };
        // (which way the columns go along it; as far as the shore turns no more than some fifty degrees from it)
        let sg = if on((mid + 1).min(n - 1)).0 - on(mid.min(n - 2)).0 >= 0.0 { 1.0 } else { -1.0 };
        let runs = |j: usize| {
            let ((t0, o0), (t1, o1), m) = (on(j), on(j + 1), normal(j));
            (t1 - t0) * sg > 0.6 * ((t1 - t0).powi(2) + (o1 - o0).powi(2)).sqrt() && -m[0] * t[1] + m[1] * t[0] > 0.6
        };
        let (mut j0, mut j1) = (mid, mid);
        while j1 + 1 < n && runs(j1) { j1 += 1; }
        while j0 > 0 && runs(j0 - 1) { j0 -= 1; }
        let half_ = (ROWS / 2) as f64;
        let (lo, hi) = { let (a, b) = (on(j0).0, on(j1).0); (a.min(b).max(1.0 - half_), a.max(b).min(half_ - 1.0)) };
        self.line = [c[0], c[1], t[0], t[1], lo, hi];
        if j1 == j0 { self.line[4] = NOWHERE; self.line[5] = NOWHERE; return; }
        let mut j = if sg > 0.0 { j0 } else { j1 - 1 };
        for i in 0..ROWS {
            let v = (i as f64 - half_).clamp(lo, hi);
            while (on(if sg > 0.0 { j + 1 } else { j }).0) < v { if sg > 0.0 { if j + 2 > j1 { break; } j += 1; } else { if j == j0 { break; } j -= 1; } }
            let ((t0, o0), (t1, o1)) = (on(j), on(j + 1));
            let (f, m, k) = (((v - t0) / (t1 - t0)).clamp(0.0, 1.0), normal(j), normal(j + 1));
            let m = [m[0] + (k[0] - m[0]) * f, m[1] + (k[1] - m[1]) * f];
            let (across, along, lean) = (-m[0] * t[1] + m[1] * t[0], m[0] * t[0] + m[1] * t[1], (o1 - o0) / (t1 - t0));
            let s = 1.0 / (across - along * lean).max(0.3);
            let (o, across, foot) = (i * WIDE * 4, -s * along / (t1 - t0), self.from / s);
            for (u, v) in self.told[o..o + 4].iter_mut().zip([o0 + (o1 - o0) * f + foot, j as f64 + f - half_ + foot * across, s, across]) { *u = half(v as f32); }
        }
    }
}

#[wasm_bindgen]
pub struct Runs {
    block: Vec<f32>,
    /// the last waves' furthest places, each farther up than the one after it, and when each was there
    came: [f64; 3],
    at: [f64; 3],
    /// the lowest the edge has been since it last turned
    low: f64,
    /// when the last step was
    then: f64,
    /// tip, high, came 3, wet 3, how far up the sand lies planed
    out: [f64; 9],
    along: Along,
}

#[wasm_bindgen]
impl Runs {
    /// `n`: the floats of the block's header and columns
    #[wasm_bindgen(constructor)]
    pub fn new(n: usize) -> Runs {
        Runs { block: vec![0.0; n], came: [NONE; 3], at: [0.0; 3], low: f64::INFINITY, then: 0.0, out: [NONE, NONE, NONE, NONE, NONE, 0.0, 0.0, 0.0, NONE], along: Along::new() }
    }
    /// where the block's header and columns are written
    pub fn room(&mut self) -> *mut f32 { self.block.as_mut_ptr() }
    /// nine 64-bit floats: the edge now and the furthest it was lately (m up the beach), the last waves' places, how wet
    /// the sand is at each, how far up the waves have planed it
    pub fn out(&self) -> *const f64 { self.out.as_ptr() }
    /// the places' map, ROWS x WIDE texels of four half floats, and its line's six 64-bit floats (`Along`), as of the last step
    pub fn map(&self) -> *const u16 { self.along.told.as_ptr() }
    pub fn line(&self) -> *const f64 { self.along.line.as_ptr() }
    /// the block in the room, seen from (x, z): whether its water comes within `reach` m (the numbers are told either way:
    /// the beach is seen from further off than its window is drawn)
    pub fn step(&mut self, x: f64, z: f64, reach: f64) -> bool {
        let b = &self.block;
        if b.len() < read::HEADER { return false; }
        let (n, stride, at) = (b[read::COLUMNS] as usize, b[read::STRIDE] as usize, b[read::AT_COLUMNS] as usize);
        let Some(columns) = b.get(at..at + n * stride) else { return false };
        let off = |q: &[f32]| { let (dx, dz) = (q[0] as f64 - x, q[1] as f64 - z); dx * dx + dz * dz };
        let some = || columns.chunks_exact(stride.max(8)).step_by(4);
        let near = some().map(off).fold(f64::INFINITY, f64::min);
        let up = b[read::TIDE] as f64 / read::SLOPE as f64;
        self.along.step(columns, stride.max(8), up, (b[read::TIME] as f64 - self.then).max(0.0), x, z);
        let (mut tip, mut high, mut k) = (0.0, 0.0, 0.0);
        for q in some().filter(|q| off(q) < near + ROUND * ROUND) { tip += q[4] as f64; high += q[6] as f64; k += 1.0; }
        if k > 0.0 {
            // (on the ground's own measure: from the mean waterline, not from where the tide has it now)
            let t = b[read::TIME] as f64;
            // (which the ground has by the coast field: read.rs STEEP)
            let by = if b[read::STEEP] > 0.0 { b[read::STEEP] as f64 } else { 1.0 };
            self.mark((tip / k + up) * by, (high / k + up) * by, t);
        }
        near <= (reach + 24.0) * (reach + 24.0)
    }
}

impl Runs {
    /// the edge as it is now against the waves before it: one that comes farther up than an older one wipes that one out
    fn mark(&mut self, tip: f64, high: f64, t: f64) {
        let (c, at) = (&mut self.came, &mut self.at);
        if c[0] <= -99.0 { *c = [tip, tip.max(high), NONE]; *at = [t, t - 20.0, 0.0]; self.low = tip; }
        self.low = self.low.min(tip);
        // (it has turned and runs up again: another wave, unless the last one was barely past)
        if tip < c[0] && tip > self.low + 0.4 && c[0] - self.low > 0.8 {
            if !(c[1] > -99.0 && c[1] - c[0] < 0.5) { c[2] = c[1]; at[2] = at[1]; }
            c[1] = c[0];
            at[1] = at[0];
            c[0] = tip;
            at[0] = t;
            self.low = tip;
        }
        if tip >= c[0] { c[0] = tip; at[0] = t; self.low = tip; }
        while c[1] > -99.0 && c[0] >= c[1] { c[1] = c[2]; at[1] = at[2]; c[2] = NONE; }
        self.out[0] = tip;
        self.out[1] = high;
        self.out[8] = (self.out[8] - TRODDEN * (t - self.then).clamp(0.0, 1.0)).max(tip).max(high);
        self.then = t;
        for i in 0..3 {
            self.out[2 + i] = c[i];
            self.out[5 + i] = if c[i] > -99.0 { 0.95 * ((at[i] - t) / DRIES).exp() } else { 0.0 };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// waves of these heights, 8 s each, up and back from 2 m; the numbers after the last
    fn after(heights: &[f64]) -> [f64; 9] {
        let mut r = Runs::new(read::HEADER + 8);
        r.block[read::VERSION] = 1.0;
        r.block[read::COLUMNS] = 1.0;
        r.block[read::STRIDE] = 8.0;
        r.block[read::AT_COLUMNS] = read::HEADER as f32;
        for i in 0..heights.len() * 80 {
            let (h, f) = (heights[i / 80], (i % 80) as f64 / 80.0);
            r.block[read::TIME] = i as f32 * 0.1;
            r.block[read::HEADER + 4] = (2.0 + (h - 2.0) * (f * std::f64::consts::PI).sin()) as f32;
            r.block[read::HEADER + 6] = r.block[read::HEADER + 6].max(r.block[read::HEADER + 4]);
            assert!(r.step(0.0, 0.0, 25.0));
        }
        r.out
    }
    #[test]
    fn a_smaller_wave_leaves_the_bigger_ones_mark() {
        let o = after(&[12.0, 9.0, 6.0]);
        assert!((o[2] - 6.0).abs() < 0.1 && (o[3] - 9.0).abs() < 0.1 && (o[4] - 12.0).abs() < 0.1, "{o:?}");
        assert!(o[5] > o[6] && o[6] > o[7] && o[7] > 0.7, "{o:?}");
    }
    #[test]
    fn a_bigger_wave_wipes_out_the_smaller_ones() {
        let o = after(&[6.0, 9.0, 12.0]);
        assert!((o[2] - 12.0).abs() < 0.1 && o[3] < -99.0 && o[4] < -99.0 && o[6] == 0.0, "{o:?}");
    }
    #[test]
    fn the_planed_sand_goes_by_the_biggest_wave() {
        let o = after(&[6.0, 12.0, 6.0, 6.0]);
        assert!(o[8] > 11.8 && o[8] < 12.01, "{o:?}");
        // (feet have it back only slowly: a tenth of a metre in 25 s; `high` is the test's own and never falls)
        let mut r = Runs::new(read::HEADER + 8);
        for i in 0..250 { r.mark(6.0, if i == 0 { 12.0 } else { 6.0 }, i as f64 * 0.1); }
        assert!((r.out[8] - 11.9).abs() < 0.01, "{:?}", r.out);
    }
    #[test]
    fn far_off_it_is_told_and_no_window_drawn() {
        let mut r = Runs::new(read::HEADER + 8);
        r.block[read::COLUMNS] = 1.0;
        r.block[read::STRIDE] = 8.0;
        r.block[read::AT_COLUMNS] = read::HEADER as f32;
        r.block[read::HEADER + 4] = 7.0;
        assert!(!r.step(500.0, 0.0, 25.0));
        assert_eq!(r.out[0], 7.0);
    }

    /// what the ground's shader makes of the map at a place (sandGlsl.ts sandReach): how wet, and how surely
    fn seen(a: &Along, x: f64, z: f64) -> (f64, f64) {
        let full = |h: u16| { let (e, m) = ((h >> 10) & 31, (h & 1023) as f64); (if h & 0x8000 != 0 { -1.0 } else { 1.0 }) * if e == 0 { m / 16777216.0 } else { (1.0 + m / 1024.0) * 2f64.powi(e as i32 - 15) } };
        let read = |k: usize, y: f64| -> [f64; 4] {
            let (i, f) = (y.floor().clamp(0.0, ROWS as f64 - 2.0) as usize, y - y.floor().clamp(0.0, ROWS as f64 - 2.0));
            std::array::from_fn(|c| full(a.told[(i * WIDE + k) * 4 + c]) * (1.0 - f) + full(a.told[((i + 1) * WIDE + k) * 4 + c]) * f)
        };
        let l = a.line;
        let (dx, dz, half_) = (x - l[0], z - l[1], (ROWS / 2) as f64);
        let (t, n) = (dx * l[2] + dz * l[3], -dx * l[3] + dz * l[2]);
        let sure = smooth(l[4], l[4] + 20.0, t) * (1.0 - smooth(l[5] - 20.0, l[5], t));
        let g = read(0, (t + half_).clamp(0.0, ROWS as f64 - 1.0));
        let (up, j) = ((n - g[0]) * g[2], g[1] + half_ + (n - g[0]) * g[3]);
        let b = (up / BIN).clamp(0.0, (BINS - 1) as f64 - 1e-3);
        let k = (b / 3.0).floor();
        let (r, q) = (b - 3.0 * k, read(1 + k as usize, j.clamp(0.0, ROWS as f64 - 1.0)));
        let (c, f) = (r.floor() as usize, r - r.floor());
        (q[c] * (1.0 - f) + q[c + 1] * f, sure)
    }
    /// a shore on a wide bend (radius 260 m, either way round), `n` columns `pitch` m apart, the first `from` m along; how far each wave runs differs along it
    fn bend(n: usize, pitch: f64, from: f64, turn: f64, tide: f64, tip: impl Fn(f64) -> f64) -> Vec<f32> {
        let mut c = Vec::new();
        for j in 0..n {
            let s = from + j as f64 * pitch;
            let w = turn * s / 260.0;
            let (x, z, nx, nz) = (9000.0 + turn * 260.0 * w.sin(), 5300.0 - 260.0 * turn * (1.0 - w.cos()), -w.sin(), -w.cos());
            c.extend([(x + nx * tide / 0.06) as f32, (z + nz * tide / 0.06) as f32, nx as f32, nz as f32, tip(s) as f32, 0.0, tip(s) as f32, 0.0]);
        }
        c
    }
    #[test]
    fn every_place_along_the_shore_has_its_own_reach() {
        for (n, pitch, turn, tide) in [(160, 160.0 / 159.0, 1.0, 0.5), (160, 160.0 / 159.0, -1.0, 0.3), (128, 1.6, 1.0, -0.5), (128, 1.6, -1.0, 0.0)] {
            let tip = |s: f64| 6.0 + 2.0 * (s / 7.0).sin();
            let up = tide / 0.06;
            let mut a = Along::new();
            let c = bend(n, pitch, -(n as f64) * pitch / 2.0, turn, tide, tip);
            a.step(&c, 8, up, 0.03, 9003.0, 5290.0);
            let (mut most, mut sum, mut k) = (0.0f64, 0.0, 0);
            for i in -45..=45 {
                let s = i as f64 * 1.37;
                let w = turn * s / 260.0;
                let (x, z, nx, nz) = (9000.0 + turn * 260.0 * w.sin(), 5300.0 - 260.0 * turn * (1.0 - w.cos()), -w.sin(), -w.cos());
                // where the wet gives way there: half of it is gone 0.5 m past the water's edge
                let at = |v: f64| seen(&a, x + nx * v, z + nz * v);
                assert!(at(tip(s) + up - 0.6).0 > 0.97, "{:?}", at(tip(s) + up - 0.6));
                let (mut lo, mut hi) = (tip(s) + up - 1.0, tip(s) + up + 3.0);
                for _ in 0..30 { let m = 0.5 * (lo + hi); if at(m).0 > 0.4 { lo = m; } else { hi = m; } }
                let e = lo - (tip(s) + up);
                if s.abs() < 45.0 { most = most.max((e - 0.7).abs()); sum += e; k += 1; assert!(at(3.0).1 > 0.99, "{s} {}", at(3.0).1); }
            }
            println!("{n} columns, turn {turn}: the wet ends {:.2} m past the water, at most {most:.2} m from 0.7", sum / k as f64);
            assert!(most < 0.3, "{most}");
            assert_eq!(seen(&a, 9000.0 + 300.0, 5300.0).1, 0.0);
        }
    }
    #[test]
    fn the_wet_stays_where_it_lies_as_the_eye_goes_by() {
        // (one wave up to 8 m, then the water back at 1 m while the eye goes 30 m along, either way)
        for go in [1.0, -1.0] {
            let mut a = Along::new();
            let tip = |s: f64| 8.0 + 2.0 * (s / 9.0).sin();
            a.step(&bend(160, 1.0, -80.0, 1.0, 0.0, tip), 8, 0.0, 0.03, 9000.0, 5290.0);
            a.step(&bend(160, 1.0, -80.0, 1.0, 0.0, tip), 8, 0.0, 0.03, 9000.0, 5290.0);
            let was: Vec<f64> = (-20..40).map(|i| seen(&a, 9010.0 * 1.0 + go * 5.0, 5297.0 - 0.25 * i as f64).0).collect();
            for k in 1..=10 { a.step(&bend(160, 1.0, -80.0 + go * 3.0 * k as f64, 1.0, 0.0, |_| 1.0), 8, 0.0, 0.03, 9000.0 + go * 3.0 * k as f64, 5290.0); }
            for (i, w) in (-20..40).zip(&was) {
                let now = seen(&a, 9010.0 * 1.0 + go * 5.0, 5297.0 - 0.25 * i as f64).0;
                assert!((now - w).abs() < 0.06, "{i}: {w} then, {now} now");
            }
        }
    }
    #[test]
    fn it_dries_and_a_stretch_unseen_is_filled() {
        let mut a = Along::new();
        let wave = |v: f64| { let mut c = bend(160, 1.0, -80.0, 1.0, 0.0, |_| v); for q in c.chunks_exact_mut(8) { q[6] = v as f32; } c };
        a.step(&wave(8.0), 8, 0.0, 0.03, 9000.0, 5290.0);
        for k in 0..900 { let _ = k; a.step(&wave(1.0), 8, 0.0, 0.1, 9000.0, 5290.0); }
        let dry = seen(&a, 9000.0, 5293.0).0;
        assert!((dry - (-1.0f64).exp()).abs() < 0.02, "{dry}");
        // (an hour away: what it was is gone, and what the last wave wet lies there)
        a.step(&wave(5.0), 8, 0.0, 3600.0, 9000.0, 5290.0);
        assert!(seen(&a, 9000.0, 5293.0).0 < 0.01 && seen(&a, 9000.0, 5296.0).0 > 0.75);
    }
    #[test]
    fn it_goes_with_the_tide() {
        // (a wave to 9 m over the waterline at high tide, then the tide down to its low and up again, small waves at its edge: the wet lies between them, wherever that is)
        let mut a = Along::new();
        let block = |tide: f64, tip: f64| { let mut c = bend(160, 1.0, -80.0, 1.0, tide, |_| tip); for q in c.chunks_exact_mut(8) { q[6] = tip as f32; } c };
        let at = |a: &Along, v: f64| seen(a, 9000.0, 5300.0 - v).0;
        a.step(&block(0.5, 9.0), 8, 0.5 / 0.06, 0.03, 9000.0, 5290.0);
        assert!(at(&a, 17.0) > 0.97 && at(&a, 19.0) < 0.01 && at(&a, 40.0) == 0.0, "{} {}", at(&a, 17.0), at(&a, 19.0));
        for k in 0..=200 { let t = 0.5 - 0.005 * k as f64; a.step(&block(t, 1.0), 8, t / 0.06, 0.03, 9000.0, 5290.0); }
        // (six seconds: the high wave's wet is all but as it was, as far up as the map still goes)
        assert!(at(&a, -12.0) > 0.97 && at(&a, -8.0) > 0.97 && at(&a, 0.0) > 0.9 && at(&a, 9.0) > 0.9, "{} {} {}", at(&a, -8.0), at(&a, 0.0), at(&a, 9.0));
        assert!(at(&a, 12.0) < 0.01, "{}", at(&a, 12.0));
        for _ in 0..3000 { a.step(&block(-0.5, 1.0), 8, -0.5 / 0.06, 0.3, 9000.0, 5290.0); }
        assert!(at(&a, -8.0) > 0.97 && at(&a, 0.0) < 0.01, "{} {}", at(&a, -8.0), at(&a, 0.0));
        for k in 0..=200 { let t = -0.5 + 0.005 * k as f64; a.step(&block(t, 1.0), 8, t / 0.06, 0.03, 9000.0, 5290.0); }
        assert!(at(&a, -6.0) > 0.97 && at(&a, 8.8) > 0.97 && at(&a, 12.0) < 0.01, "{} {} {}", at(&a, -6.0), at(&a, 8.8), at(&a, 12.0));
    }
}
