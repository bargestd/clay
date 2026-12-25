//! The water the boats under way throw up (run.rs), told as the shore's splashes are drawn (src/render/shore/splash.ts): groups of sixteen
//! drops, each group twelve numbers, its flight worked out in the vertex shader from the moment it was thrown. Off a canoe's bow to both
//! sides, and far more of it when she comes down on a wave; what her propeller kicks up; and a jet ski's: a sheet from under her out to
//! each side, the most of it on the outside of a turn, and the tail of her jet. Nothing is kept of a drop here: what is thrown follows
//! from the clock and where each boat is by it, so the same clock throws the same water.
use crate::{buoy::water_on, js, run::{Runs, CRAFTS}, view};

/// the numbers of a group: place and moment; velocity along the ground, how high it goes, how wide a drop is; how far round its place it
/// begins, the height under which it is gone, its kind and how much of the sixteen, a die.
/// A boat's handful is thrown over all the way she makes till the next (`stretch`): told as a place round it below none, with how long that is, and the
/// way itself where the height under which it is gone would be (8 cm under where each drop begins, for all of a boat's)
pub const GROUP: usize = 12;
/// how far under where it begins a boat's drop is gone (m; splash.ts DROP_VS has the same)
pub const UNDER: f32 = 0.08;
/// the longest a handful is thrown over (s), and the farthest she goes meanwhile that can be told (m)
const LONGEST: f64 = 0.2;
const FARTHEST: f64 = 7.8;
/// `round` of a handful thrown over `span` seconds (hundredths of it before the point), and the way she makes meanwhile: a sixteenth of a metre along
/// the ground, a hundred and twenty-eighth up, a byte each
fn stretch(round: f64, span: f64, way: [f64; 3]) -> [f32; 2] {
    let q = |v: f64, of: f64| ((v * of).round() + 128.0).clamp(0.0, 255.0);
    [-(round.clamp(0.001, 0.99) + (span * 100.0).floor()) as f32, (q(way[0], 16.0) + 256.0 * q(way[1], 16.0) + 65536.0 * q(way[2], 128.0)) as f32]
}
/// a speed as what it throws goes by it: past some 60 km/h a hull runs on less of herself and what comes off her goes no higher nor farther out for it
/// (by the square of it a ski at 100 threw her sides' water two metres up and eleven out, puffs that stood by themselves on the open water beside her wake,
/// 25 Dec 2026)
fn throws(v: f64) -> f64 { let q = v / 17.0; v / (1.0 + q * q * q * q).sqrt().sqrt() }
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
    From { craft: 1, ahead: -0.10, long: 0.9, side: 0.60, to: &BOTH, along: 0.42, out: 0.34, high: [0.04, 0.0026], slam: 0.30, turn: 1.0, size: 0.022, round: 0.08, how: SHEET, share: 1.0, every: 0.045 },
    From { craft: 1, ahead: -0.20, long: 1.0, side: 0.60, to: &BOTH, along: 0.40, out: 0.34, high: [0.05, 0.0036], slam: 0.40, turn: 1.0, size: 0.17, round: 0.10, how: BEADS, share: 0.55, every: 0.04 },
    From { craft: 1, ahead: -0.05, long: 0.8, side: 0.59, to: &BOTH, along: 0.46, out: 0.32, high: [0.02, 0.0021], slam: 0.30, turn: 1.0, size: 0.070, round: 0.10, how: FILM, share: 0.45, every: 0.034 },
    From { craft: 1, ahead: -0.60, long: 0.8, side: 0.60, to: &BOTH, along: 0.34, out: 0.26, high: [0.02, 0.0013], slam: 0.22, turn: 1.0, size: 0.080, round: 0.10, how: FILM, share: 0.45, every: 0.045 },
    From { craft: 1, ahead: -0.98, long: 0.1, side: 0.0, to: &MID, along: -0.10, out: 0.0, high: [0.03, 0.0024], slam: 0.0, turn: 0.0, size: 0.022, round: 0.14, how: SHEET, share: 1.0, every: 0.05 },
    From { craft: 1, ahead: -1.0, long: 0.2, side: 0.0, to: &MID, along: -0.04, out: 0.0, high: [0.05, 0.0030], slam: 0.0, turn: 0.0, size: 0.17, round: 0.16, how: BEADS, share: 0.55, every: 0.05 },
    From { craft: 1, ahead: -1.02, long: 0.2, side: 0.0, to: &MID, along: -0.06, out: 0.0, high: [0.03, 0.0017], slam: 0.0, turn: 0.0, size: 0.085, round: 0.16, how: FILM, share: 0.45, every: 0.045 },
];

/// what the player's jet ski throws besides, by how hard her jet pushes: the tail, a jet of white water that stands up behind her and falls back in drops,
/// and the wash of it where she pushes off
const TAIL: [From; 4] = [
    From { craft: 1, ahead: -1.02, long: 0.1, side: 0.0, to: &MID, along: 0.20, out: 0.0, high: [0.35, 0.0032], slam: 0.0, turn: 0.0, size: 0.10, round: 0.06, how: FILM, share: 0.55, every: 0.024 },
    From { craft: 1, ahead: -1.02, long: 0.1, side: 0.0, to: &MID, along: 0.16, out: 0.0, high: [0.45, 0.0038], slam: 0.0, turn: 0.0, size: 0.16, round: 0.08, how: BEADS, share: 0.7, every: 0.03 },
    From { craft: 1, ahead: -1.02, long: 0.1, side: 0.0, to: &MID, along: 0.10, out: 0.0, high: [0.30, 0.0024], slam: 0.0, turn: 0.0, size: 0.024, round: 0.10, how: SHEET, share: 1.0, every: 0.03 },
    From { craft: 1, ahead: -1.10, long: 0.5, side: 0.0, to: &MID, along: -0.12, out: 0.0, high: [0.14, 0.0], slam: 0.0, turn: 0.0, size: 0.16, round: 0.22, how: FILM, share: 0.5, every: 0.04 },
];
/// thrown by her engine, not by her way through the water
fn driven(f: &From) -> bool { f.how == JET || f.ahead < -0.9 }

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
            // (the player's: her own beam, her engine as it pushes, the way she lies)
            let mine = runs.kept(k);
            let push = mine.map_or(1.0, |m| m.engine.abs());
            let wide = mine.map_or(1.0, |m| m.k.beam as f64 / CRAFTS[runs.craft(k)].beam);
            let more: &[From] = if mine.is_some() { &TAIL } else { &[] };
            let (craft, wake, force) = (runs.craft(k), runs.wake(k).min(1.6), throws(now.speed));
            let seen = |f: &From| f.craft == craft && (far < DROPS_TO || f.how == FILM);
            // (in the air at once: how many a second, and how long each flies)
            let need = |white: bool| -> f64 {
                FROM.iter().chain(more).filter(|f| seen(f) && (f.how == FILM || !white) && (push > 0.05 || !driven(f)))
                    .map(|f| f.to.len() as f64 * often / f.every * (0.12 + 0.9 * ((f.high[0] + f.high[1] * force * force).max(0.02) * wake).sqrt())).sum()
            };
            // (where there is room for less than a third of it, the white of it alone: a few throws of everything, picked by chance, hung about her as
            // single round puffs of dots, 25 Dec 2026)
            let all = need(false);
            let white = left < all * 0.3;
            let up = if white { need(true) } else { all };
            let keep = (left / up.max(1e-6)).min(1.0);
            left -= up * keep;
            if keep < 0.02 { self.told[k] = t; continue; }
            // (she has her share of the room whether she is seen or not: a turn of the camera changes nothing of what the others throw)
            if !view::sees(&view, [now.x, 1.0, now.z], ROUND) { continue; }
            let from = self.told[k].max(t - FLIES);
            self.told[k] = t;
            let half = runs.half(k);
            let ride = if mine.is_some() { None } else { self.rode.get(k * 8..k * 8 + 8).map(|r| water_on(r)) };
            for (i, f) in FROM.iter().chain(more).enumerate().filter(|(_, f)| seen(f) && (f.how == FILM || !white) && (push > 0.05 || !driven(f))) {
                let every = f.every / often;
                // (till the next of them that is not left out)
                let span = (every / keep).min(LONGEST);
                for (q, s) in f.to.iter().enumerate() {
                    let shift = k as f64 * 0.618 + i as f64 * 0.37 + s * 0.27;
                    let mut j = (from / every + shift).floor() + 1.0;
                    while (j - shift) * every <= t {
                        let when = (j - shift) * every;
                        j += 1.0;
                        if self.out.len() >= MOST * GROUP { return MOST; }
                        let a = runs.boat(k, when);
                        // (her engine kicks the water up before she has any way; what her planks throw comes with it)
                        let go = if mine.is_some() && driven(f) { push } else { ((a.speed - 1.6) / 3.0).clamp(0.0, 1.0) };
                        if go <= 0.0 { continue; }
                        // (one throw is never as the last)
                        let die = dice(k, i * 2 + q, j as i64);
                        // (what is left out is left out evenly: a stream of it, not clumps)
                        if (j * keep).floor() == ((j - 1.0) * keep).floor() { continue; }
                        // (her bow is at -x of her model)
                        let ahead = f.ahead * half + f.long * ((die * 17.0).fract() - 0.5);
                        let x = -ahead;
                        // (and how much the water rises for a metre on along her way)
                        let (level, down, rises) = match mine {
                            Some(m) => (m.level[0] + m.level[1] * x + m.level[2] * x * x, m.comes, -m.level[1] - 2.0 * m.level[2] * x),
                            None => ride.map_or((flat as f64, 0.0, 0.0), |r| { let l = r.level(x); (l, r.comes(x), r.level(x - 1.0) - l) }),
                        };
                        let fast = throws(a.speed);
                        // (+: she turns to the right, and throws it out to her left)
                        let bent = (1.0 - f.turn * s * a.speed * a.speed * a.bend / 5.0).clamp(0.2, 2.2);
                        let high = ((f.high[0] + f.high[1] * fast * fast) * bent + f.slam * (down - 0.25).max(0.0)) * go * wake;
                        if high < 0.025 { continue; }
                        let high = high * (0.55 + 0.9 * die);
                        // (down again by now: one of long ago)
                        if t - when > 0.3 + span + 0.265 * (19.62 * high).sqrt() { continue; }
                        let e = mine.map_or([a.ex, a.ez], |m| m.lies);
                        let (r, more, side) = ([-e[1], e[0]], 0.85 + 0.3 * (die * 7.0).fract(), f.side * wide);
                        let (along, fast) = (a.speed * more, fast * more);
                        let out = f.out * s * bent.sqrt() * fast + 0.4 * s * f.slam * (down - 0.25).max(0.0);
                        // (as she turns or is set sideways her planks come after it there: it leaves them no slower than they come, or they went over it and
                        // it hung in her bow, 25 Dec 2026)
                        let swing = a.speed * a.bend;
                        let on = a.ex * r[0] + a.ez * r[1];
                        let comes = a.speed * on + swing * ahead;
                        let out = if f.out > 0.0 { s * (s * out).max((s * comes).min(6.0) + 0.5 * f.out * fast - s * on * f.along * along) } else { out };
                        let v = [a.ex * f.along * along + r[0] * out, a.ez * f.along * along + r[1] * out];
                        let p = [a.x + e[0] * ahead + r[0] * s * side, a.z + e[1] * ahead + r[1] * s * side];
                        let more = (f.share * (0.7 + 0.6 * high)).min(1.0);
                        let size = f.size * if f.how == FILM || f.how == BEADS { 0.7 + 0.9 * high } else { 0.8 + 0.5 * die };
                        // (where she is as the last of the handful goes)
                        let b = runs.boat(k, when + span);
                        let round = swing * span;
                        let way = [0, 1].map(|i| [b.x - a.x, b.z - a.z][i] + round * (r[i] * ahead - e[i] * s * side));
                        let far = js::root(way[0], way[1]);
                        let (way, far) = if far > FARTHEST { ([way[0] * FARTHEST / far, way[1] * FARTHEST / far], FARTHEST) } else { (way, far) };
                        let [round, way] = stretch(f.round, span, [way[0], way[1], rises.clamp(-0.4, 0.4) * far.min(2.5)]);
                        self.out.extend([(p[0] - ox) as f32, level as f32 + 0.02, (p[1] - oz) as f32, when as f32, v[0] as f32, v[1] as f32, high as f32, size as f32,
                            round, way, f.how + 0.99 * more as f32, die as f32]);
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
    /// how long a handful is thrown over and the way she makes meanwhile, read back as splash.ts DROP_VS reads them; at full speed the handfuls join
    #[test]
    fn stretched() {
        let read = |[r, w]: [f32; 2]| ((-r).fract(), (-r).floor() * 0.01, [w % 256.0, ((w % 65536.0) / 256.0).floor(), (w / 65536.0).floor()].map(|v| v - 128.0));
        for (round, span, way) in [(0.07, 0.125, [3.5, -7.75, 0.25]), (0.22, 0.2, [-7.8, 0.0, -0.9]), (0.06, 0.0, [0.0; 3])] {
            let (r, s, [x, z, y]) = read(stretch(round, span, way));
            assert!((r as f64 - round).abs() < 1e-4 && (s as f64 - span).abs() < 0.0101, "{r} {s}");
            assert!((x as f64 / 16.0 - way[0]).abs() < 0.04 && (z as f64 / 16.0 - way[1]).abs() < 0.04 && (y as f64 / 128.0 - way[2]).abs() < 0.005, "{x} {z} {y}");
        }
        assert!(throws(8.0) > 7.8 && throws(28.0) < 17.0);
    }
    /// round a bend a canoe's planks do not go over what her bow throws while it flies
    #[test]
    fn out_of_her() {
        let mut runs = Runs::default();
        runs.set(&[2.0, 2.0, 0.0, 6.0, 1.0, 1.0, 16.0, 0.0, 0.0, 200.0, 30.0, 4.0, 1.0, 12.0, 1.0, 1.0, 10.0, 60.0, 60.0, 120.0, 60.0, 120.0, 120.0, 60.0, 120.0]);
        let (k, mut s, mut worst, mut n) = ((0..2).find(|&k| runs.craft(k) == 0).unwrap(), Spray::default(), 9.0f64, 0);
        for i in 0..2400 {
            let t = i as f64 * 0.05;
            let now = runs.boat(k, t);
            s.tell(&runs, t, [0.0, 0.0], [now.x + 8.0, now.z], 0.0, 512);
            for g in s.out.chunks_exact(GROUP).filter(|g| g[10] >= 7.0) {
                let g: Vec<f64> = g.iter().map(|v| *v as f64).collect();
                let a = runs.boat(k, g[3]);
                let d = [g[0] - a.x, g[2] - a.z];
                let (ahead, side) = (d[0] * a.ex + d[1] * a.ez, d[1] * a.ex - d[0] * a.ez);
                if ahead < 3.0 || side.abs() > 2.0 || a.bend.abs() < 0.01 { continue; }
                n += 1;
                for q in 1..=8 {
                    let (dt, b) = (q as f64 * 0.075, runs.boat(k, g[3] + q as f64 * 0.075));
                    if dt > 0.265 * (19.62 * g[6]).sqrt() { break; }
                    let d = [g[0] + g[4] * 0.8 * dt - b.x, g[2] + g[5] * 0.8 * dt - b.z];
                    let (ahead, off) = (d[0] * b.ex + d[1] * b.ez, (d[1] * b.ex - d[0] * b.ez) * side.signum());
                    let u = 0.5 - ahead / crate::craft::LONG;
                    if !(0.0..1.0).contains(&u) { continue; }
                    // (how far out her planks are where the water flies: a hand over the level it left)
                    let ([half, side], [_, floor]) = (crate::craft::section(u, 0.0), crate::craft::section(u, std::f64::consts::FRAC_PI_2));
                    let up = (1.0 - (0.52 - floor) / (side - floor)).clamp(0.0, 1.0);
                    worst = worst.min(off - half * (1.0 - up * up).sqrt());
                }
            }
        }
        println!("{n} throws off her bow in a bend: {worst:.2} m from her side at the nearest");
        assert!(n > 100 && worst > -0.05, "{n} {worst}");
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
                assert!(g.iter().all(|v| v.is_finite()) && g[3] as f64 <= t + 1e-4 && g[3] as f64 > t - 0.0502 && g[8] < 0.0 && g[9] >= 0.0 && g[9] < 16777216.0, "{g:?} at {t}");
                assert!(g[6] > 0.0 && g[6] < 2.0 && g[7] < 0.9);
                top = top.max(g[6]);
                if g[10] >= 7.0 && (g[8].abs().fract() - 0.08).abs() < 1e-4 {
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
