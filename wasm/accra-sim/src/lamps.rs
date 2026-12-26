//! Whose lamps light the street at night (Quality.lifeHeadlights, lifeHeadlightMax, lifeBeams; src/npc/headlights.ts, which
//! makes lights of them every frame): the nearest vehicles with their lamps on, of those near enough for the near and
//! middle levels and within the view's cone (Cam::sees), chosen as the snapshot is written and put at its end.
//!
//! A light fades out as it nears the first vehicle left out (or the reach), so one taking another's place, or coming into
//! range, brightens from nothing instead of appearing; the beams the same at their own count. The sums are in doubles, as
//! src/npc/headlights.ts had them until 25 Dec 2026 (the check against it: examples/cullcheck.rs, tools/occlusion/lampcheck.mjs).

/// floats a chosen vehicle: its places at the last snapshot and now (x, height, z, yaw each), the climb with the steering, the
/// model slot, the light's weight and the beam's, braking (1) or not, how far off it is
pub const SEL: usize = 14;
/// chosen at most, whatever is asked for
pub const MOST: usize = 24;

#[derive(Default)]
pub struct Lamps {
    /// vehicles lit at most (0: nothing is looked at), beams in the air at most, how far (m)
    cap: usize,
    beams: usize,
    reach: f64,
    /// the nearest so far in order (one more than kept: the first left out says where the fade ends): squared distance, and
    /// the record's first float
    n: usize,
    dist: [f32; MOST + 1],
    rec: [u32; MOST + 1],
}

impl Lamps {
    pub fn set(&mut self, cap: usize, beams: usize, reach: f32) {
        (self.cap, self.beams, self.reach, self.n) = (cap.min(MOST), beams.min(cap).min(MOST), reach as f64, 0);
    }

    /// Whether anything is chosen at all
    #[inline]
    pub fn on(&self) -> bool {
        self.cap > 0
    }

    pub fn begin(&mut self) {
        self.n = 0;
    }

    /// One vehicle: the first float of its record, and the record; `cam`: the camera from the snapshot's origin (three's axes)
    #[inline]
    pub fn look(&mut self, at: usize, o: &[f32], cam: [f64; 3]) {
        // (flags + 8 x kind, a quarter on it while the lights flash; bit 2 of the flags: lamps on)
        if (o[9] % 8.0) < 4.0 {
            return;
        }
        let d2: f64 = (0..3).map(|i| (o[4 + i] as f64 - cam[i]).powi(2)).sum();
        let k = self.cap + 1;
        if d2 >= self.reach * self.reach || (self.n == k && d2 >= self.dist[k - 1] as f64) {
            return;
        }
        let mut j = if self.n < k {
            self.n += 1;
            self.n - 1
        } else {
            k - 1
        };
        while j > 0 && self.dist[j - 1] as f64 > d2 {
            self.dist[j] = self.dist[j - 1];
            self.rec[j] = self.rec[j - 1];
            j -= 1;
        }
        self.dist[j] = d2 as f32;
        self.rec[j] = at as u32;
    }

    /// The chosen ones written from texel `at` on: how many, and the texel after them
    pub fn write(&self, out: &mut [f32], at: usize) -> (usize, usize) {
        let n = self.n.min(self.cap);
        let end = at + (n * SEL).div_ceil(4);
        if n == 0 || end * 4 > out.len() {
            return (0, at);
        }
        let far = |k: usize| (self.dist[k] as f64).sqrt();
        let beam_reach = self.reach.min(80.0);
        let cut_l = if self.n > self.cap { far(self.cap) } else { self.reach };
        let nb = self.beams.min(n);
        let cut_b = if self.n > nb { far(nb) } else { beam_reach }.min(beam_reach);
        let (fade_l, fade_b) = ((self.reach * 0.15).max(6.0), 6.0);
        for k in 0..n {
            let (r, d) = (self.rec[k] as usize, far(k));
            let o: [f32; 12] = core::array::from_fn(|i| out[r + i]);
            // (its lights flashing to wave another through: mind.rs flashing; the main beam, twice the light and half again
            // the beam in the air)
            let flash = o[9] - o[9].floor() > 0.125;
            let s = &mut out[at * 4 + k * SEL..(at * 4) + (k + 1) * SEL];
            s[..8].copy_from_slice(&o[..8]);
            s[8] = o[10];
            s[9] = (o[9] / 8.0).floor() % 64.0;
            s[10] = (((cut_l - d) / fade_l).clamp(0.0, 1.0) * if flash { 2.0 } else { 1.0 }) as f32;
            s[11] = if k < nb { (((cut_b - d) / fade_b).clamp(0.0, 1.0) * if flash { 1.5 } else { 1.0 }) as f32 } else { 0.0 };
            // (braking: bit 0 of the flags, as the vehicle's shader lights its brake lamps)
            s[12] = (o[9] % 8.0).floor() % 2.0;
            s[13] = d as f32;
        }
        (n, end)
    }
}
