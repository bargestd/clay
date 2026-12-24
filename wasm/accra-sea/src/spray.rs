//! The water the boats under way throw up (run.rs), told as the shore's splashes are drawn (src/render/shore/splash.ts): groups of sixteen
//! drops, each group twelve numbers, its flight worked out in the vertex shader from the moment it was thrown. Off a canoe's bow to both
//! sides, and far more of it when she comes down on a wave; what her propeller kicks up; and a jet ski's: a sheet from under her out to
//! each side, the most of it on the outside of a turn, and the tail of her jet. Nothing is kept of a drop here: what is thrown follows
//! from the clock and where each boat is by it, so the same clock throws the same water.
use crate::{buoy::water_on, js, run::{Runs, CRAFTS}, view};

/// the numbers of a group: place and moment; velocity along the ground, how high it goes, how wide a drop is; how far round its place it
/// begins, the height under which it is gone, its kind and how much of the sixteen, a die
pub const GROUP: usize = 12;
/// the most groups of one telling
pub const MOST: usize = 1024;
/// how far off single drops are seen, and the white of it (m)
const DROPS_TO: f64 = 75.0;
const WHITE_TO: f64 = 300.0;
/// how far from her what a boat throws is still in the air (m), and for how long at most (s)
const ROUND: f64 = 22.0;
const FLIES: f64 = 1.9;
/// kinds (splash.ts DROP_VS): a torn film drawn out the way it flies, the white of what is thrown; a jet straight up; a sheet of drops one way
const FILM: f32 = 8.0;
const JET: f32 = 5.0;
const SHEET: f32 = 7.0;
/// handfuls of round drops, some far higher and wider than the rest
const BEADS: f32 = 9.0;

/// a place on a boat that throws water
struct From {
    craft: usize,
    /// along her (of her half length, forward), and over how much of her there (m): off a length of her, not out of one point
    ahead: f64,
    long: f64,
    /// how far out from her middle: outside her planks where the water stands (m), and to which sides (1: her right)
    side: f64,
    to: &'static [f64],
    /// how fast it goes, of her own speed: the way she goes, and out
    along: f64,
    out: f64,
    /// how high (m): so much, and with the square of her speed
    high: [f64; 2],
    /// how much higher for a metre a second she comes down on the water there, and how much more on the outside of a turn
    slam: f64,
    turn: f64,
    size: f64,
    /// over how much of a place it begins (m)
    round: f64,
    how: f32,
    /// how much of the sixteen, and how often (s)
    share: f64,
    every: f64,
}
const BOTH: [f64; 2] = [-1.0, 1.0];
const RIGHT: [f64; 1] = [1.0];
const MID: [f64; 1] = [0.0];
// (the white of it is torn film, long the way it flies and breaking up as it goes, in among the drops: each piece a picture of threads and
// beads (froth.rs film), so seven of a group are a crowd. In round clumps it hung about her like
// balls of cotton, and what started within her planks lay in her, 24 Dec 2026)
// (and off the edge of it handfuls of round drops, higher and wider than the white of it goes: of torn film and streaks alone it was brush
// strokes, Kobina, 24 Dec 2026: "I see not real water droplets in splashes")
const FROM: [From; 12] = [
    // a canoe: a sheet to each side where her stem parts the water, a lower one along her shoulder; more of it when she comes down on a
    // wave; and what her propeller kicks up, off her right quarter where the motor hangs
    From { craft: 0, ahead: 0.86, long: 0.7, side: 0.52, to: &BOTH, along: 0.50, out: 0.30, high: [0.05, 0.0065], slam: 0.42, turn: 0.4, size: 0.018, round: 0.07, how: SHEET, share: 0.9, every: 0.085 },
    From { craft: 0, ahead: 0.84, long: 1.0, side: 0.62, to: &BOTH, along: 0.46, out: 0.34, high: [0.08, 0.0085], slam: 0.55, turn: 0.4, size: 0.13, round: 0.10, how: BEADS, share: 0.5, every: 0.08 },
    From { craft: 0, ahead: 0.84, long: 0.9, side: 0.62, to: &BOTH, along: 0.52, out: 0.30, high: [0.03, 0.0052], slam: 0.42, turn: 0.4, size: 0.075, round: 0.10, how: FILM, share: 0.45, every: 0.07 },
    From { craft: 0, ahead: 0.70, long: 1.3, side: 0.76, to: &BOTH, along: 0.45, out: 0.24, high: [0.03, 0.0045], slam: 0.28, turn: 0.4, size: 0.016, round: 0.07, how: SHEET, share: 0.6, every: 0.11 },
    From { craft: 0, ahead: -0.70, long: 0.5, side: 0.85, to: &RIGHT, along: -0.06, out: 0.0, high: [0.04, 0.0055], slam: 0.1, turn: 0.0, size: 0.018, round: 0.16, how: JET, share: 0.8, every: 0.07 },
    // a jet ski: a flat sheet off the edge of her bottom to each side, torn film with drops off its edge, a second one lower and farther
    // back; the tail of her jet
    From { craft: 1, ahead: -0.10, long: 0.9, side: 0.43, to: &BOTH, along: 0.42, out: 0.34, high: [0.04, 0.0026], slam: 0.30, turn: 1.0, size: 0.022, round: 0.08, how: SHEET, share: 1.0, every: 0.045 },
    From { craft: 1, ahead: -0.20, long: 1.0, side: 0.43, to: &BOTH, along: 0.40, out: 0.34, high: [0.05, 0.0036], slam: 0.40, turn: 1.0, size: 0.17, round: 0.10, how: BEADS, share: 0.55, every: 0.04 },
    From { craft: 1, ahead: -0.05, long: 0.8, side: 0.42, to: &BOTH, along: 0.46, out: 0.32, high: [0.02, 0.0021], slam: 0.30, turn: 1.0, size: 0.070, round: 0.10, how: FILM, share: 0.45, every: 0.034 },
    From { craft: 1, ahead: -0.60, long: 0.8, side: 0.44, to: &BOTH, along: 0.34, out: 0.26, high: [0.02, 0.0013], slam: 0.22, turn: 1.0, size: 0.080, round: 0.10, how: FILM, share: 0.45, every: 0.045 },
    From { craft: 1, ahead: -1.15, long: 0.1, side: 0.0, to: &MID, along: -0.10, out: 0.0, high: [0.03, 0.0024], slam: 0.0, turn: 0.0, size: 0.022, round: 0.14, how: SHEET, share: 1.0, every: 0.05 },
    From { craft: 1, ahead: -1.18, long: 0.2, side: 0.0, to: &MID, along: -0.04, out: 0.0, high: [0.05, 0.0030], slam: 0.0, turn: 0.0, size: 0.17, round: 0.16, how: BEADS, share: 0.55, every: 0.05 },
    From { craft: 1, ahead: -1.20, long: 0.2, side: 0.0, to: &MID, along: -0.06, out: 0.0, high: [0.03, 0.0017], slam: 0.0, turn: 0.0, size: 0.085, round: 0.16, how: FILM, share: 0.45, every: 0.045 },
];

#[derive(Default)]
pub struct Spray {
    /// up to when it has been told (the boats' clock)
    upto: f64,
    /// how each boat rides, as the place worker said last: heave, pitch, roll, when, and the water against her waterline (buoy.rs `at`,
    /// `wave`), 8 a boat; none: she stands on the flat sheet
    rode: Vec<f32>,
    pub out: Vec<f32>,
    /// up to when each boat has been told: one the picture has nothing of throws nothing, and what she has in the air as she comes into it is
    /// told then, all at once
    told: Vec<f64>,
    /// the boats that are near, the nearest first: how far, which
    near: Vec<(f64, usize)>,
}
/// a throw's own die (0 to 1), by whose it is, off which place and side of her, and which in the row of them: told again it is the same
fn dice(boat: usize, from: usize, which: i64) -> f64 {
    let mut x = (which as u32).wrapping_mul(747796405) ^ (from as u32).wrapping_mul(2654435769) ^ (boat as u32).wrapping_mul(277803737);
    x = (x ^ (x >> 16)).wrapping_mul(0x21f0aaad);
    x = (x ^ (x >> 15)).wrapping_mul(0x735a2d97);
    ((x ^ (x >> 15)) >> 8) as f64 / 16777216.0
}
impl Spray {
    pub fn rides(&mut self, at: &[f32], wave: &[f32]) {
        if at.len() != wave.len() { self.rode.clear(); return; }
        self.rode.clear();
        for (a, w) in at.chunks_exact(4).zip(wave.chunks_exact(4)) { self.rode.extend_from_slice(a); self.rode.extend_from_slice(w); }
    }
    /// what is thrown up to `t` (the boats' clock), its places measured from (ox, oz); `flat`: the level of a sheet without waves;
    /// `room`: how many groups the drawing holds (Quality.wakeSpray): the nearest boats have what they throw, the others what is left, or
    /// what one threw would be gone in the air for what the next one throws. How many groups
    pub fn tell(&mut self, runs: &Runs, t: f64, [ox, oz]: [f64; 2], eye: [f64; 2], flat: f32, room: usize) -> usize {
        self.out.clear();
        self.out.reserve(MOST * GROUP);
        // (after a jump of the clock nothing is made up for)
        let from = if t - self.upto > 0.25 || t < self.upto { t - 0.02 } else { self.upto };
        if from != self.upto || self.told.len() != runs.boats.len() { self.told.clear(); self.told.resize(runs.boats.len(), from); }
        self.upto = t;
        let view = view::now();
        // (fewer of them where there is room for few)
        let often = (room as f64 / 224.0).clamp(0.4, 1.3);
        let mut left = room as f64 * 0.94;
        self.near.clear();
        for k in 0..runs.boats.len() {
            let now = runs.boat(k, t);
            let far = js::root(now.x - eye[0], now.z - eye[1]);
            if far < WHITE_TO && runs.wake(k) > 0.0 { self.near.push((far, k)); } else { self.told[k] = t; }
        }
        self.near.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for n in 0..self.near.len() {
            let (far, k) = self.near[n];
            let now = runs.boat(k, t);
            let (craft, wake, speed) = (runs.craft(k), runs.wake(k).min(1.6), now.speed);
            let seen = |f: &From| f.craft == craft && (far < DROPS_TO || f.how == FILM);
            // (in the air at once: how many a second, and how long each flies)
            let up: f64 = FROM.iter().filter(|f| seen(f)).map(|f| f.to.len() as f64 * often / f.every * (0.12 + 0.9 * ((f.high[0] + f.high[1] * speed * speed).max(0.02) * wake).sqrt())).sum();
            let keep = (left / up.max(1e-6)).min(1.0);
            left -= up * keep;
            if keep < 0.02 { self.told[k] = t; continue; }
            // (she has her share of the room whether she is seen or not: a turn of the camera changes nothing of what the others throw)
            if !view::sees(&view, [now.x, 1.0, now.z], ROUND) { continue; }
            let from = self.told[k].max(t - FLIES);
            self.told[k] = t;
            let half = CRAFTS[craft].half;
            let ride = self.rode.get(k * 8..k * 8 + 8).map(|r| water_on(r));
            for (i, f) in FROM.iter().enumerate().filter(|(_, f)| seen(f)) {
                let every = f.every / often;
                for (q, s) in f.to.iter().enumerate() {
                    let shift = k as f64 * 0.618 + i as f64 * 0.37 + s * 0.27;
                    let mut j = (from / every + shift).floor() + 1.0;
                    while (j - shift) * every <= t {
                        let when = (j - shift) * every;
                        j += 1.0;
                        if self.out.len() >= MOST * GROUP { return MOST; }
                        let a = runs.boat(k, when);
                        let go = ((a.speed - 1.6) / 3.0).clamp(0.0, 1.0);
                        if go <= 0.0 { continue; }
                        // (one throw is never as the last)
                        let die = dice(k, i * 2 + q, j as i64);
                        if (die * 43.0).fract() > keep { continue; }
                        // (her bow is at -x of her model)
                        let ahead = f.ahead * half + f.long * ((die * 17.0).fract() - 0.5);
                        let x = -ahead;
                        let (level, down) = ride.map_or((flat as f64, 0.0), |r| (r.level(x), r.comes(x)));
                        // (+: she turns to the right, and throws it out to her left)
                        let bent = (1.0 - f.turn * s * a.speed * a.speed * a.bend / 5.0).clamp(0.2, 2.2);
                        let high = ((f.high[0] + f.high[1] * a.speed * a.speed) * bent + f.slam * (down - 0.25).max(0.0)) * go * wake;
                        if high < 0.025 { continue; }
                        let high = high * (0.55 + 0.9 * die);
                        // (down again by now: one of long ago)
                        if t - when > 0.3 + 0.265 * (19.62 * high).sqrt() { continue; }
                        let (r, fast) = ([-a.ez, a.ex], a.speed * (0.85 + 0.3 * (die * 7.0).fract()));
                        let out = f.out * s * bent.sqrt() * fast + 0.4 * s * f.slam * (down - 0.25).max(0.0);
                        let v = [a.ex * f.along * fast + r[0] * out, a.ez * f.along * fast + r[1] * out];
                        let p = [a.x + a.ex * ahead + r[0] * s * f.side, a.z + a.ez * ahead + r[1] * s * f.side];
                        let more = (f.share * (0.7 + 0.6 * high)).min(1.0);
                        let size = f.size * if f.how == FILM || f.how == BEADS { 0.7 + 0.9 * high } else { 0.8 + 0.5 * die };
                        self.out.extend([(p[0] - ox) as f32, level as f32 + 0.02, (p[1] - oz) as f32, when as f32, v[0] as f32, v[1] as f32, high as f32, size as f32,
                            f.round as f32, level as f32 - 0.06, f.how + 0.99 * more as f32, die as f32]);
                    }
                }
            }
        }
        self.out.len() / GROUP
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// what is in the air of a boat in the picture is the same whether or not she was in it a moment ago
    #[test]
    fn thrown_in_view() {
        let mut runs = Runs::default();
        runs.set(&[2.0, 2.0, 0.0, 6.0, 1.0, 1.0, 16.0, 0.0, 0.0, 200.0, 30.0, 4.0, 1.0, 12.0, 1.0, 1.0, 10.0, 60.0, 60.0, 120.0, 60.0, 120.0, 120.0, 60.0, 120.0]);
        let eye = [60.0, 2.0, -60.0];
        let (mut all, mut some) = (Spray::default(), Spray::default());
        let (mut air, mut seen): (Vec<Vec<f32>>, Vec<Vec<f32>>) = (vec![], vec![]);
        let (mut a, mut b, mut looked, mut backs) = (0, 0, 0, 0);
        for i in 0..6000 {
            let t = 3.0 + i as f64 / 60.0;
            // (looking at the ski for two seconds, away for two)
            let ski = runs.boat(1, t);
            let way = (-(ski.x - eye[0])).atan2(-(ski.z - eye[2])) + if i / 120 % 2 == 0 { 0.2 } else { 2.6 };
            view::tell(None);
            a += all.tell(&runs, t, [0.0, 0.0], [eye[0], eye[2]], 0.0, 512);
            air.extend(all.out.chunks_exact(GROUP).map(|g| g.to_vec()));
            let v = view::tests::level(eye, way, None);
            view::tell(Some(v));
            let n = some.tell(&runs, t, [0.0, 0.0], [eye[0], eye[2]], 0.0, 512);
            b += n;
            seen.extend(some.out.chunks_exact(GROUP).map(|g| g.to_vec()));
            // (when they are down at the latest: splash.ts)
            let up = |g: &Vec<f32>| t - (g[3] as f64) < 0.12 + 0.265 * (19.62 * g[6] as f64).sqrt();
            air.retain(up);
            seen.retain(up);
            // (which of the picture's drops are missing)
            if i > 130 && v.sees([ski.x, 1.0, ski.z], 0.0) {
                looked += 1;
                // (past where single drops are told she has her white water alone, also what she threw before she got there)
                let far = js::root(ski.x - eye[0], ski.z - eye[2]) >= DROPS_TO;
                let of = |g: &&Vec<f32>| v.sees([g[0] as f64, 1.0, g[2] as f64], 0.0) && (!far || g[10] as i32 == FILM as i32);
                let same = |x: &Vec<f32>, y: &Vec<f32>| (0..GROUP).all(|k| (x[k] - y[k]).abs() < 1e-4);
                for g in air.iter().filter(of) { assert!(seen.iter().any(|s| same(s, g)), "{g:?} at {t}"); }
            }
            if n > 40 { backs += 1; }
        }
        view::tell(None);
        println!("{a} groups told of all, {b} of those looked at; {looked} frames compared, {backs} times told at once");
        assert!(looked > 2500 && b < a * 7 / 10 && backs > 10);
    }
    /// a jet ski and a canoe under way: water thrown both ways, the most on the outside of a bend, none from one that lies still, the
    /// same clock the same water
    #[test]
    fn thrown_water() {
        let mut runs = Runs::default();
        runs.set(&[2.0, 2.0, 0.0, 6.0, 1.0, 1.0, 16.0, 0.0, 0.0, 200.0, 30.0, 4.0, 1.0, 12.0, 1.0, 1.0, 10.0, 60.0, 60.0, 120.0, 60.0, 120.0, 120.0, 60.0, 120.0]);
        assert_eq!(runs.boats.len(), 2);
        let mut s = Spray::default();
        let (mut n, mut most, mut left, mut right, mut top) = (0, 0, 0.0, 0.0, 0.0f32);
        for i in 0..1200 {
            let t = i as f64 * 0.05;
            let c = s.tell(&runs, t, [0.0, 0.0], [60.0, -60.0], 0.0, 128);
            most = most.max(c);
            if i == 0 { continue; }
            n += c;
            for g in s.out.chunks_exact(GROUP) {
                assert!(g.iter().all(|v| v.is_finite()) && g[3] as f64 <= t + 1e-4 && g[3] as f64 > t - 0.0502, "{g:?} at {t}");
                assert!(g[6] > 0.0 && g[6] < 2.0 && g[7] < 0.9);
                top = top.max(g[6]);
                if g[10] >= 7.0 && g[8] == 0.08 {
                    let a = runs.boat(1, g[3] as f64);
                    let out = (-a.ez) * g[4] as f64 + a.ex * g[5] as f64;
                    if a.bend.abs() > 0.02 { if out * a.bend < 0.0 { left += g[6] as f64 } else { right += g[6] as f64 } }
                }
            }
        }
        // (nothing starts in a canoe: at the height the water stands at her side, and a hand over it, her planks are nearer her middle)
        for f in FROM.iter().filter(|f| f.craft == 0) {
            for q in [-0.5, 0.5] {
                let u = 0.5 - (f.ahead * 7.0 + q * f.long) / crate::craft::LONG;
                let ([half, side], [_, floor]) = (crate::craft::section(u, 0.0), crate::craft::section(u, std::f64::consts::FRAC_PI_2));
                let up = (1.0 - (0.52 - floor) / (side - floor)).clamp(0.0, 1.0);
                assert!(f.side - f.round > half * (1.0 - up * up).sqrt(), "at {u:.2} of her: {:.2} from her middle, her planks at {:.2}", f.side - f.round, half * (1.0 - up * up).sqrt());
            }
        }
        // (two dozen boats and little room: the nearest keep theirs)
        let many: Vec<f64> = [1.0].into_iter().chain([4.0, 1.0, 12.0, 24.0, 1.0, 10.0, 60.0, 60.0, 120.0, 60.0, 120.0, 120.0, 60.0, 120.0]).collect();
        let (mut few, mut lot) = (Runs::default(), 0);
        few.set(&many);
        let mut s2 = Spray::default();
        for i in 0..600 { lot += s2.tell(&few, 5.0 + i as f64 * 0.05, [0.0, 0.0], [60.0, -60.0], 0.0, 16); }
        println!("{} boats with room for 16: {:.0} a second", few.boats.len(), lot as f64 / 30.0);
        assert!(lot as f64 / 30.0 < 16.0 / 0.25);
        println!("{:.0} groups a second, {most} at once; the outside of a bend has {:.1} times the inside's; the highest {top:.2} m", n as f64 / 60.0, left / right);
        assert!(n > 60 * 25 && n < 60 * 220 && left > 1.6 * right);
    }
}
