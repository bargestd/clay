//! What floats on gpuocean's waves (src/gen/place/buoy.ts, in TypeScript until 23 Dec 2026), in the place worker: each
//! hull's water at its middle, bow, stern and both sides, and out of that its heave, pitch and roll and how fast each is
//! changing. With the wind's own waves (Quality.surf) a hull is a weight on the water: it is asked at eight places round its waterline,
//! she comes after it in her own time, and where it stands against her sides goes along with the answer (`ride`).
use crate::{bed::Beach, run::{holds, leans, marks, stands, Runs, CRAFTS, PASSING}, swell::Surf, waves::{Noise, Waves}, windsea::Heights};

/// numbers a floater: x, z, its length's direction (cos, sin of its turn), its length and beam (m), sea or inland, the
/// water's depth (src/render/assetGeo.ts FLOATER)
pub const FLOATER: usize = 8;

/// what floats sits on the bed with this much water left under its waterline (m)
const SITS: f64 = 0.3;
/// where the water round a hull is asked: along it (shares of its length) and to either side (a share of its beam)
const ALONG: [f64; 4] = [-0.45, -0.15, 0.15, 0.45];
const SIDE: f64 = 0.36;
/// the longest the hulls are let run on by themselves (s); after more than that they are set down on the water as it is
const LONGEST: f64 = 0.5;
/// what one step of each number of `wave` is worth (src/render/kit/material.ts FLOAT_PARS): the level (m), the slopes along and across,
/// the bend along (per m)
pub const WAVE_STEP: [f64; 4] = [0.001, 0.0005, 0.0005, 0.00025];

/// a hull on its way: heave (m), pitch and roll (rad), how fast each goes, and the water as it last was under it: its level (m), its
/// slopes along and across, its bend along (per m)
#[derive(Clone, Copy, Default)]
struct Ride { at: [f64; 3], v: [f64; 3], sea: [f64; 4] }

/// what the page says of the water along the runs (run.rs `along`): its depth (m), its share of the waves it lacks, and its place off the
/// shore (3, as `off`)
pub const WATER: usize = 5;

pub struct Buoys {
    pub noise: Noise,
    /// the boats under way: their rows come after those that lie, set down where each is before every step
    pub runs: Runs,
    /// how many of `hulls` lie
    lying: usize,
    /// WATER along each run, one after another
    water: Vec<f32>,
    /// the sea's waves and the inland water's: their local frames' origins with them; None, that water is not there
    pub waves: [Option<(f64, f64, Waves)>; 2],
    pub hulls: Vec<f32>,
    /// each one's share of the waves its water lacks (empty: none lacks any)
    pub calm: Vec<f32>,
    /// each one's own place off the shore (m, NaN: not known) and the way out to sea there (x, z), and how much of the waves a
    /// water look drawn over it takes out (empty: no surf)
    pub off: Vec<f32>,
    pub still: Vec<f32>,
    /// the surf, as the page has it (swell.rs follow)
    pub surf: Option<Box<Surf>>,
    /// the wind's waves as the page draws them (windsea.rs Heights set); none: only gpuocean's own, and the hulls lie on them as they did
    pub wind: Option<Box<Heights>>,
    ways: Vec<Ride>,
    /// heave, pitch, roll when last asked, and when that was
    last: Vec<f32>,
    last_t: f64,
    /// 4 a floater: heave (m), pitch, roll (rad), the time; 3 a floater: their rates
    pub at: Vec<f32>,
    pub rate: Vec<f32>,
    /// 4 a floater, with the wind's waves: the water against its still waterline, in its own frame (`packed`)
    pub wave: Vec<f32>,
}

/// a number and how fast it changes in one: whole steps of the number times 4096, and of its rate (a step is twice the number's, a
/// second). Both whole in a float of 24 bits
fn packed(v: f64, rate: f64, step: f64) -> f32 {
    ((v / step).round().clamp(-2047.0, 2047.0) * 4096.0 + (rate / (2.0 * step)).round().clamp(-2047.0, 2047.0)) as f32
}

/// the water on a boat's sides as she rides, out of what the page has of an answer (`at`, then `wave`, 4 each): how high it stands over
/// the mean level along her (m from her middle, + to her stern), and how fast it comes up her there (m/s: she comes down on it)
#[derive(Clone, Copy)]
pub struct On { level: [f64; 3], comes: [f64; 3] }
pub fn water_on(r: &[f32]) -> On {
    let part = |k: usize| { let p = r[4 + k] as f64; let v = ((p + 2048.0) / 4096.0).floor(); (v * WAVE_STEP[k], (p - v * 4096.0) * 2.0 * WAVE_STEP[k]) };
    let (a, b, d) = (part(0), part(1), part(3));
    On { level: [r[0] as f64 + a.0, b.0 + (r[1] as f64).tan(), d.0], comes: [a.1, b.1, d.1] }
}
impl On {
    pub fn level(&self, x: f64) -> f64 { self.level[0] + self.level[1] * x + self.level[2] * x * x }
    pub fn comes(&self, x: f64) -> f64 { self.comes[0] + self.comes[1] * x + self.comes[2] * x * x }
}

impl Buoys {
    pub fn new(size: usize) -> Self {
        Buoys { noise: Noise::new(size), runs: Runs::default(), lying: 0, water: Vec::new(), waves: [None, None], hulls: Vec::new(), calm: Vec::new(), off: Vec::new(), still: Vec::new(), surf: None, wind: None, ways: Vec::new(), last: Vec::new(), last_t: 0.0, at: Vec::new(), rate: Vec::new(), wave: Vec::new() }
    }
    /// `hulls`: those that lie; the boats under way come after them
    pub fn floaters(&mut self, hulls: &[f32]) {
        self.lying = hulls.len() / FLOATER;
        let n = self.lying + self.runs.boats.len();
        self.hulls = hulls.to_vec();
        self.hulls.resize(n * FLOATER, 0.0);
        self.last = vec![0.0; n * 3];
        self.at = vec![0.0; n * 4];
        self.rate = vec![0.0; n * 3];
        self.wave = vec![0.0; n * 4];
        self.ways = vec![Ride::default(); n];
        self.calm.clear();
        self.off.clear();
        self.stills();
        self.last_t = 0.0;
    }
    /// the runs (run.rs Runs::set), and the water along them; the floaters are told again after it
    pub fn under_way(&mut self, row: &[f64], water: &[f32]) {
        self.runs.set(row);
        self.water = water.to_vec();
        let lie = self.hulls[..self.lying * FLOATER].to_vec();
        let (calm, off) = (std::mem::take(&mut self.calm), std::mem::take(&mut self.off));
        self.floaters(&lie);
        self.calm = calm;
        self.off = off;
    }
    /// each boat under way set down where it is at `t` (the runs' own clock)
    fn steer(&mut self, t: f64) {
        let m = self.runs.boats.len();
        if m == 0 { return; }
        let n = self.lying + m;
        self.calm.resize(n, 0.0);
        if self.off.len() != n * 3 { let had = self.off.len() / 3; self.off.resize(n * 3, f32::NAN); if had < self.lying { self.off[had * 3..].fill(f32::NAN); } }
        self.still.resize(n, 0.0);
        let surf = self.surf.as_deref();
        for k in 0..m {
            let a = self.runs.boat(k, t);
            let (run, phase) = self.runs.boats[k];
            let (i, c0) = (self.lying + k, self.runs.craft(k));
            // (the water there, between two of its marks)
            let first: usize = self.runs.list[..run].iter().map(marks).sum();
            let (r, c) = (&self.runs.list[run], marks(&self.runs.list[run]));
            let u = (t / r.round() + phase).rem_euclid(1.0) * c as f64;
            let (p, f) = ((u as usize).min(c - 1), u.fract() as f32);
            let w = |e: usize| -> f32 {
                let at = |q: usize| self.water.get((first + q) * WATER + e).copied();
                match (at(p), at((p + 1) % c)) { (Some(a), Some(b)) => a + (b - a) * f, _ => if e == 0 { 9.0 } else if e == 2 { f32::NAN } else { 0.0 } }
            };
            // (her bow is at -x of her model)
            self.hulls[i * FLOATER..(i + 1) * FLOATER].copy_from_slice(&[a.x as f32, a.z as f32, -a.ex as f32, a.ez as f32, CRAFTS[c0].half as f32 * 2.0, CRAFTS[c0].beam as f32, 0.0, w(0)]);
            self.calm[i] = w(1);
            for e in 0..3 { self.off[i * 3 + e] = w(2 + e); }
            self.still[i] = surf.map_or(0.0, |s| s.stilled(a.x, -a.z) as f32);
        }
    }
    /// the beaches (bed.rs Beach::read), for the surf on them
    pub fn beach(&mut self, b: Beach) {
        self.surf.get_or_insert_with(|| Box::new(Surf::new())).set_beach(b);
        self.stills();
    }
    fn stills(&mut self) {
        let Some(s) = &self.surf else { return };
        self.still = self.hulls.chunks_exact(FLOATER).map(|h| s.stilled(h[0] as f64, -h[1] as f64)).collect();
    }
    /// `t`: the page's clock, `run`: the boats'
    pub fn step(&mut self, t: f64, run: f64) {
        self.steer(run);
        if self.wind.is_some() { return self.ride(t, run); }
        let dt = if self.last_t > 0.0 { (t - self.last_t).max(1e-3) } else { 0.0 };
        for (i, h) in self.hulls.chunks_exact(FLOATER).enumerate() {
            let v = |k: usize| h[k] as f64;
            let (x, z, cx, sx, l, b, kind, depth) = (v(0), v(1), v(2), v(3), v(4), v(5), h[6] as i32 as usize & 1, v(7));
            let (mut heave, mut pitch, mut roll) = (0.0, 0.0, 0.0);
            if let Some((ox, oz, w)) = &self.waves[kind] {
                // (the hull's own frame: its length along (cos, -sin) of its turn in three.js x, z; its beam across that)
                let (ax, az, bx, bz) = (cx, -sx, sx, cx);
                // (sheltered water has a share of the sea's waves, as gpuocean draws it there)
                let damp = if kind == 0 { 1.0 - self.calm.get(i).copied().unwrap_or(0.0) as f64 } else { 1.0 };
                // (the surf comes in under it, and wears the sea's own waves down; the tide carries all of it)
                let surf = self.surf.as_deref().filter(|s| kind == 0 && s.on > 0.0);
                let (off, tide) = (surf.and_then(|_| self.off.get(i * 3..i * 3 + 3)).filter(|o| o[0].is_finite()), surf.map_or(0.0, |s| s.tide));
                let calm = 1.0 - damp;
                let damp = damp * surf.map_or(1.0, |s| off.map_or(1.0, |o| s.chop(o[0] as f64)) * (1.0 - self.still.get(i).copied().unwrap_or(0.0) as f64));
                let at = |dx: f64, dz: f64| {
                    let sea = w.height(&self.noise, x + dx - ox, z + dz - oz) * damp;
                    let (Some(s), Some(o)) = (surf, off) else { return sea };
                    sea + s.height(x + dx, -(z + dz), o[0] as f64 + o[1] as f64 * dx + o[2] as f64 * dz, calm).0
                };
                let k = if kind == 0 { ((depth + tide - 0.3) / 1.2).clamp(0.0, 1.0) } else { 1.0 };
                let (hb, hs) = (at(ax * l * 0.45, az * l * 0.45), at(-ax * l * 0.45, -az * l * 0.45));
                let (hp, hq, hm) = (at(bx * b * 0.5, bz * b * 0.5), at(-bx * b * 0.5, -bz * b * 0.5), at(0.0, 0.0));
                heave = ((hb + hs + hp + hq) * 0.125 + hm * 0.5) * k;
                // (it goes up and down with the tide, and at low water it sits on the bed)
                if surf.is_some() { heave = (heave + tide).max(SITS - depth); }
                // (a hull spans its waves: it pitches and rolls by the slope across it, a little less than the water does)
                pitch = ((hb - hs) * k).atan2(l * 0.9) * 0.85;
                roll = ((hq - hp) * k).atan2(b) * 0.6;
            }
            let (now, last) = ([heave, pitch, roll], &mut self.last[i * 3..i * 3 + 3]);
            for (k, lim) in [3.0, 1.0, 1.0].into_iter().enumerate() {
                if dt > 0.0 { self.rate[i * 3 + k] = ((now[k] - last[k] as f64) / dt).clamp(-lim, lim) as f32; }
                self.at[i * 4 + k] = now[k] as f32;
                last[k] = now[k] as f32;
            }
            self.at[i * 4 + 3] = t as f32;
        }
        if dt <= 0.0 { self.rate.fill(0.0); }
        self.last_t = t;
    }

    /// the same with weight: the water round each hull (its level under it, how it slopes along and across, how it bends along it), and
    /// the hull after it. A canoe of two metres' beam goes up and down in 1.7 s and rolls in 2.6: short waves pass along her sides, the
    /// swell carries her, and she leans on after a wave has gone. (She was laid flat on the water at each answer: "boats don't obey
    /// waves", Kobina, 23 Dec 2026)
    fn ride(&mut self, t: f64, run: f64) {
        let gone = t - self.last_t;
        let whole = self.last_t <= 0.0 || !(gone > 0.0 && gone <= LONGEST);
        let steps = if whole { 0 } else { (gone * 60.0).ceil() as usize };
        let surf = self.surf.as_deref().filter(|s| s.on > 0.0);
        let wind = self.wind.as_deref();
        for (i, h) in self.hulls.chunks_exact(FLOATER).enumerate() {
            let v = |k: usize| h[k] as f64;
            let (x, z, cx, sx, l, b, kind, depth) = (v(0), v(1), v(2), v(3), v(4).max(0.5), v(5).max(0.3), h[6] as i32 as usize & 1, v(7));
            let Some((ox, oz, w)) = &self.waves[kind] else {
                self.ways[i] = Ride::default();
                self.at[i * 4..i * 4 + 4].copy_from_slice(&[0.0, 0.0, 0.0, t as f32]);
                self.rate[i * 3..i * 3 + 3].fill(0.0);
                self.wave[i * 4..i * 4 + 4].fill(0.0);
                continue;
            };
            let (ax, az, bx, bz) = (cx, -sx, sx, cx);
            let calm = if kind == 0 { self.calm.get(i).copied().unwrap_or(0.0) as f64 } else { 0.0 };
            let surf = surf.filter(|_| kind == 0);
            let off = surf.and_then(|_| self.off.get(i * 3..i * 3 + 3)).filter(|o| o[0].is_finite());
            let tide = surf.map_or(0.0, |s| s.tide);
            let still = surf.map_or(1.0, |_| 1.0 - self.still.get(i).copied().unwrap_or(0.0) as f64);
            // (the shares each has there: ocean.wgsl vs_grid)
            let long = (1.0 - calm) * still * surf.map_or(1.0, |s| off.map_or(1.0, |o| s.chop(o[0] as f64)));
            let short = if kind == 0 { (1.0 - 0.85 * calm) * still } else { 0.0 };
            // (what lies is rocked by the boats that pass; one under way meets their waves too fast to tell them from the sea's)
            let mut passing = [[0.0; 4]; PASSING];
            let met = if kind == 0 && i < self.lying { self.runs.passing(x, z, run, &mut passing) } else { 0 };
            let at = |dx: f64, dz: f64| {
                let mut y = w.height(&self.noise, x + dx - ox, z + dz - oz) * long;
                for p in &passing[..met] { y += p[0] * (p[1] + p[2] * dx + p[3] * dz).cos(); }
                if short > 0.0 { if let Some(f) = wind { y += f.height(x + dx, z + dz) * short; } }
                if let (Some(s), Some(o)) = (surf, off) { y += s.height(x + dx, -(z + dz), o[0] as f64 + o[1] as f64 * dx + o[2] as f64 * dz, calm).0; }
                y
            };
            let (mut m, mut lean) = ([0.0; 4], 0.0);
            for (m, u) in m.iter_mut().zip(ALONG) {
                let (dx, dz) = (ax * l * u, az * l * u);
                let (p, q) = (at(dx + bx * b * SIDE, dz + bz * b * SIDE), at(dx - bx * b * SIDE, dz - bz * b * SIDE));
                *m = 0.5 * (p + q);
                lean += p - q;
            }
            let (ends, mids) = (0.5 * (m[0] + m[3]), 0.5 * (m[1] + m[2]));
            let bend = (ends - mids) / (0.18 * l * l);
            let sea = [mids - 0.0225 * l * l * bend + tide, (0.45 * (m[3] - m[0]) + 0.15 * (m[2] - m[1])) / (0.45 * l), lean / (8.0 * SIDE * b), bend];
            // (under way she lies by her speed and her turning as well, and stands in the wave she makes: up at her bow, down amidships)
            let (trim, heel, lift, own_wave, held_by) = if i >= self.lying {
                let (a, c) = (self.runs.boat(i - self.lying, run), self.runs.craft(i - self.lying));
                let (p, r, up) = leans(&a, c);
                (p, r, up, (a.speed / 5.0).powi(2).min(1.6) * self.runs.list[self.runs.boats[i - self.lying].0].wake.min(1.5) * stands(c), holds(a.speed, c))
            } else { (0.0, 0.0, 0.0, 0.0, 1.0) };
            // where she would lie on it (a hull is widest amidships: most of what carries her is there)
            let lies = |s: &[f64; 4]| [s[0] + 0.045 * l * l * s[3] + lift, s[1].clamp(-0.6, 0.6).atan() + trim, -s[2].clamp(-0.7, 0.7).atan() + heel];
            // (on the bed at low water)
            let floor = SITS - depth;
            let r = &mut self.ways[i];
            let was = if whole { sea } else { r.sea };
            let per = if whole { 0.0 } else { 1.0 / gone };
            if whole {
                *r = Ride { at: lies(&sea), ..Ride::default() };
                if r.at[0] < floor { r.at = [floor, 0.0, 0.0]; }
            } else {
                // how quickly she answers, by how deep she sits and how wide she is, and how soon she is at rest again
                let sits = (0.22 * b).clamp(0.2, 0.5);
                // (at speed the water she meets holds her to it far harder than her weight does: a jet ski that answered in her own slow time
                // flew level at twelve metres a second while the sea went up and down under her, 24 Dec 2026)
                let up = (9.81 / (1.8 * sits)).sqrt() * held_by;
                let own = [up, 1.05 * up, std::f64::consts::TAU / (1.36 * b).clamp(1.2, 3.2) * held_by.sqrt()];
                let rests = if held_by > 1.5 { [0.65, 0.65, 0.35] } else { [0.35, 0.4, 0.2] };
                const MOST: [f64; 3] = [4.0, 1.5, 1.5];
                let (from, to) = (lies(&was), lies(&sea));
                let h = gone / steps as f64;
                for j in 1..=steps {
                    let f = j as f64 / steps as f64;
                    let held = ((floor + 0.1 - r.at[0]) * 10.0).clamp(0.0, 1.0);
                    for k in 0..3 {
                        let want = (from[k] + (to[k] - from[k]) * f) * if k > 0 { 1.0 - held } else { 1.0 };
                        let pull = own[k] * own[k] * (want - r.at[k]) + 2.0 * (rests[k] + if k > 0 { held } else { 0.0 }) * own[k] * ((to[k] - from[k]) * per - r.v[k]);
                        // (up as hard as the water pushes; down, no more than twice her own weight: over a steep crest she leaves it for a moment)
                        let pull = if k == 0 { pull.max(-22.0) } else { pull };
                        r.v[k] = (r.v[k] + pull * h).clamp(-MOST[k], MOST[k]);
                        r.at[k] += r.v[k] * h;
                    }
                    if r.at[0] < floor { r.at[0] = floor; r.v[0] = r.v[0].max(0.0); }
                }
            }
            // the water against her own waterline as she lies
            let (tp, tr) = (r.at[1].tan(), r.at[2].tan());
            let rest = [sea[0] - r.at[0] - 0.05 * own_wave, sea[1] - tp - 0.011 * own_wave, sea[2] + tr, sea[3] + 0.0042 * own_wave];
            let rate = [(sea[0] - was[0]) * per - r.v[0], (sea[1] - was[1]) * per - r.v[1] * (1.0 + tp * tp), (sea[2] - was[2]) * per + r.v[2] * (1.0 + tr * tr), (sea[3] - was[3]) * per];
            r.sea = sea;
            for k in 0..3 { self.at[i * 4 + k] = r.at[k] as f32; self.rate[i * 3 + k] = r.v[k] as f32; }
            self.at[i * 4 + 3] = t as f32;
            for k in 0..4 { self.wave[i * 4 + k] = packed(rest[k], rate[k], WAVE_STEP[k]); }
        }
        self.last_t = t;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::waves::{COPIES, LAYER, MAX_LAYERS};
    /// a canoe that lies in flat water, and another that passes thirty metres off: still before, rocked after, still again
    #[test]
    fn rocked_by_a_wake() {
        let mut b = Buoys::new(4);
        b.floaters(&[30.0, 0.0, 1.0, 0.0, 14.0, 1.9, 0.0, 9.0]);
        b.waves[0] = Some((0.0, 0.0, { let mut w = Waves::new(); w.set(&[0.0; COPIES * 4], &[0.0; MAX_LAYERS * LAYER], 0); w }));
        b.wind = Some(Box::new(Heights::new()));
        // (up a line a kilometre long and back; she turns at its ends, far from here)
        b.under_way(&[1.0, 2.0, 0.0, 6.0, 1.0, 1.0, 10.0, 0.0, -500.0, 0.0, 500.0], &[]);
        let round = b.runs.list[0].round();
        let abeam = (0..4000).map(|k| round * k as f64 / 4000.0).min_by(|p, q| { let d = |t: f64| { let a = b.runs.boat(0, t); a.x.hypot(a.z) }; d(*p).total_cmp(&d(*q)) }).unwrap();
        let (mut roll, mut heave) = ([0.0f64; 3], [0.0f64; 3]);
        b.last_t = 0.0;
        for k in 0..2400 {
            let s = -20.0 + k as f64 / 30.0;
            b.step(100.0 + s, abeam + s);
            assert!(b.at[..3].iter().all(|v| v.is_finite()));
            let e = if s < 0.0 { 0 } else if s < 30.0 { 1 } else if s > 45.0 { 2 } else { continue };
            roll[e] = roll[e].max(b.at[2].abs() as f64);
            heave[e] = heave[e].max(b.at[0].abs() as f64);
        }
        println!("a canoe passed at 30 m: rolls {:.1} deg, heaves {:.2} m (before {:.2}, after {:.2})", roll[1].to_degrees(), heave[1], heave[0], heave[2]);
        assert!(heave[0] < 0.01 && heave[2] < 0.02 && heave[1] > 0.03 && heave[1] < 0.6 && roll[1].to_degrees() > 0.8 && roll[1].to_degrees() < 20.0);
    }
    /// a boat under way beside one that lies: where her run has her, bow up and riding the waves she meets
    #[test]
    fn goes_and_rides() {
        let mut b = Buoys::new(4);
        b.floaters(&[100.0, 50.0, 1.0, 0.0, 9.0, 1.9, 0.0, 9.0]);
        b.waves[0] = Some((0.0, 0.0, { let mut w = Waves::new(); w.set(&[0.0; COPIES * 4], &[0.0; MAX_LAYERS * LAYER], 0); w }));
        b.wind = Some(Box::new(Heights::new()));
        b.under_way(&[2.0, 2.0, 0.0, 5.0, 2.0, 1.0, 10.0, 0.0, 0.0, 200.0, 30.0, 2.0, 1.0, 10.0, 1.0, 1.0, 14.0, 0.0, 50.0, 200.0, 90.0], &[]);
        assert!(b.at.len() == 16 && b.hulls.len() == 4 * FLOATER && b.hulls[3 * FLOATER + 4] < 3.0);
        let (mut ski, mut out, mut deep) = ([0.0f64; 3], [0.0f64; 2], [0.0f64; 2]);
        let (mut up, mut n, mut high) = (0.0f64, 0.0f64, 0.0f64);
        for k in 0..1200 {
            let t = 1.0 + k as f64 / 20.0;
            b.wind.as_mut().unwrap().set([0.8, 0.6, 1.0 / 53.0, 0.21, 1.0, t]);
            b.step(t, t);
            let a = b.runs.boat(0, t);
            assert!((b.hulls[FLOATER] as f64 - a.x).abs() < 1e-3 && (b.hulls[FLOATER + 3] as f64 - a.ez).abs() < 1e-3);
            if k > 60 { up += b.ways[1].at[1]; high += b.ways[1].at[0].powi(2); n += 1.0; for e in 0..3 { ski[e] += b.ways[3].at[e]; }
                // (the water against her own waterline, two decimetres up her: at her stern, and under her middle)
                for (e, x) in [0.95, 0.0].into_iter().enumerate() {
                    let r = &b.ways[3];
                    let w = 0.2 + r.sea[0] - r.at[0] + (r.sea[1] - r.at[1].tan()) * x + r.sea[3] * x * x;
                    deep[e] += w;
                    if w < 0.0 { out[e] += 1.0; }
                }
            }
        }
        println!("a jet ski: lifted {:.3} m, her bow up {:.1} deg; her stern {:.3} m deep and out of the water {:.0}% of the time, her middle {:.3} m and {:.0}%",
            ski[0] / n, -(ski[1] / n).to_degrees(), deep[0] / n, 100.0 * out[0] / n, deep[1] / n, 100.0 * out[1] / n);
        assert!(ski[0] / n > 0.02 && ski[0] / n < 0.14 && -(ski[1] / n).to_degrees() > 2.0 && out[0] / n < 0.06);
        println!("under way: her bow up {:.2} deg on the whole, heave {:.3} m", -(up / n).to_degrees(), (high / n).sqrt());
        assert!(-(up / n).to_degrees() > 0.8 && -(up / n).to_degrees() < 4.0 && (high / n).sqrt() > 0.02);
    }
    /// canoes on a wind sea: they go with it, softer than it and after it, and the shader's line on them is where the water is
    #[test]
    fn canoes_ride() {
        let mut b = Buoys::new(4);
        let n = 24;
        let hulls: Vec<f32> = (0..n).flat_map(|i| { let a = i as f32 * 0.7; [100.0 + 37.0 * i as f32, 50.0 - 21.0 * i as f32, a.cos(), a.sin(), 9.0, 1.9, 0.0, 9.0] }).collect();
        b.floaters(&hulls);
        b.waves[0] = Some((0.0, 0.0, { let mut w = Waves::new(); w.set(&[0.0; COPIES * 4], &[0.0; MAX_LAYERS * LAYER], 0); w }));
        b.wind = Some(Box::new(Heights::new()));
        let (hz, secs) = (20.0, 60.0);
        let (mut sum, mut water, mut line, mut leap, mut count) = ([0.0f64; 3], [0.0f64; 3], 0.0f64, 0.0f64, 0.0f64);
        let mut before: Vec<f32> = Vec::new();
        for k in 0..(hz * secs) as usize {
            let t = 1.0 + k as f64 / hz;
            b.wind.as_mut().unwrap().set([0.8, 0.6, 1.0 / 53.0, 0.21, 1.0, t]);
            b.step(t, t);
            if k > 60 {
                for i in 0..n {
                    let r = &b.ways[i];
                    for e in 0..3 { sum[e] += r.at[e].powi(2); }
                    water[0] += r.sea[0].powi(2); water[1] += r.sea[1].powi(2); water[2] += r.sea[2].powi(2);
                    line += (r.sea[0] - r.at[0]).powi(2);
                    // (what the shader makes of the last answer now, against what it is told now)
                    for e in 0..4 {
                        let was = before[i * 4 + e];
                        let v = ((was + 2048.0) / 4096.0).floor();
                        let guess = (v as f64 + (was - v * 4096.0) as f64 * 2.0 / hz) * WAVE_STEP[e];
                        let now = ((b.wave[i * 4 + e] + 2048.0) / 4096.0).floor() as f64 * WAVE_STEP[e];
                        if e == 0 { leap = leap.max((guess - now).abs()); }
                    }
                    count += 1.0;
                }
            }
            before = b.wave.clone();
        }
        let r = |v: f64| (v / count).sqrt();
        println!("water {:.3} m, slopes {:.3} along {:.3} across; hulls {:.3} m, pitch {:.2} deg, roll {:.2} deg; the line moves {:.3} m on them, {leap:.3} m at most between two answers",
            r(water[0]), r(water[1]), r(water[2]), r(sum[0]), r(sum[1]).to_degrees(), r(sum[2]).to_degrees(), r(line));
        assert!(r(sum[0]) > 0.02 && r(sum[2]).to_degrees() > 1.0 && r(sum[2]).to_degrees() < 9.0 && leap < 0.05);
    }
}
