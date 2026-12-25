//! What lies on a fishing beach and off it (src/gen/place/aquatic.ts, the editor's Fishing Beach): the canoes drawn up with their bows down the
//! beach, those at anchor with their heads to the swell, the wooden boats further out, the smokers, stalls and umbrellas behind, and the catch by some canoes.
//!
//! The canoes are the sizes a Ghanaian beach has, in the shares the 2016 canoe frame survey counted (docs/worklog/craft-models-session.md): at
//! James Town 116 of 279 worked purse seines, from the largest hulls, 97 set nets, 34 drift nets, 32 lines; at La, Osu and Nungua mostly small
//! ones. The heavy ones lie nearest the water, for it takes a crew on rollers to move one; two people carry a dugout up the beach.
//! Laid out once when the beach is drawn or changed, in the place worker; nothing of it runs in a frame.
use crate::craft_table::{kind, CANOE, CANOE_LARGE, CANOE_LARGEST, CANOE_SMALL, FISHING_BOAT};
use std::f64::consts::{PI, TAU};

/// what a row names besides a craft (kind x 16 and which of its designs): from here on, in this order
pub const THINGS: u32 = 1024;
pub const SMOKER: u32 = THINGS;
pub const TABLE: u32 = THINGS + 1;
pub const TANK: u32 = THINGS + 2;
pub const UMBRELLA: u32 = THINGS + 3;
pub const CHAIR: u32 = THINGS + 5;
pub const CART: u32 = THINGS + 6;
pub const PADDLE: u32 = THINGS + 7;
/// (and which of catch.rs's, times 256)
pub const CATCH: u32 = THINGS + 8;
/// a row: what, x, y (north), turned, its size along, up and across, and the height it floats at (not a number: it stands on the ground)
pub const ROW: usize = 8;
const SEA: f64 = 0.0;

/// how many of each, and which canoes: 0 every size, 1 the big ones of James Town and Chorkor, 2 the small ones of La and Osu
#[derive(Clone, Copy, Default)]
pub struct Ask { pub beached: usize, pub afloat: usize, pub boats: usize, pub smokers: usize, pub umbrellas: usize, pub fleet: u32, pub seed: u32 }

/// (core/hash.ts hash32)
fn hash32(mut x: u32) -> u32 { x ^= x >> 16; x = x.wrapping_mul(0x7feb352d); x ^= x >> 15; x = x.wrapping_mul(0x846ca68b); x ^ (x >> 16) }
struct Rnd(u32);
impl Rnd {
    fn one(&mut self) -> f64 { self.0 = hash32(self.0.wrapping_add(0x9e3779b9)); (self.0 & 0xffffff) as f64 / 16777216.0 }
    fn from(&mut self, a: f64, b: f64) -> f64 { a + (b - a) * self.one() }
    fn below(&mut self, n: u32) -> u32 { (self.one() * n as f64) as u32 }
}

/// ground taken: its middle, the way it lies, half its length and half its width
#[derive(Clone, Copy)]
struct Patch { x: f64, y: f64, d: [f64; 2], l: f64, w: f64 }
impl Patch {
    fn round(x: f64, y: f64, r: f64) -> Patch { Patch { x, y, d: [1.0, 0.0], l: r, w: r } }
    fn meets(&self, o: &Patch) -> bool {
        let (dx, dy) = (o.x - self.x, o.y - self.y);
        [self.d, [-self.d[1], self.d[0]], o.d, [-o.d[1], o.d[0]]].iter().all(|a| {
            let reach = |p: &Patch| p.l * (p.d[0] * a[0] + p.d[1] * a[1]).abs() + p.w * (-p.d[1] * a[0] + p.d[0] * a[1]).abs();
            (dx * a[0] + dy * a[1]).abs() < reach(self) + reach(o)
        })
    }
}

fn inside(x: f64, y: f64, ring: &[[f64; 2]]) -> bool {
    let mut c = false;
    let mut j = ring.len() - 1;
    for i in 0..ring.len() {
        let ([xi, yi], [xj, yj]) = (ring[i], ring[j]);
        if (yi > y) != (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi { c = !c; }
        j = i;
    }
    c
}

/// `high`: the ground's height; `wet`: water stands or runs there
pub fn lay(ring: &[[f64; 2]], ask: Ask, high: impl Fn(f64, f64) -> f64, water: impl Fn(f64, f64) -> bool) -> Vec<f64> {
    let mut out: Vec<f64> = Vec::new();
    if ring.len() < 3 { return out; }
    let mut rnd = Rnd(ask.seed.max(1));
    let mut taken: Vec<Patch> = Vec::new();
    let (mut lo, mut hi) = ([f64::MAX; 2], [f64::MIN; 2]);
    for p in ring { for k in 0..2 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
    let wet = |x: f64, y: f64| high(x, y) < SEA + 0.15 || water(x, y);
    // down to the sea, from the ground's fall: over all of the beach, and at a place, where that is much the same way
    let falls = |x: f64, y: f64, e: f64| { let g = [high(x + e, y) - high(x - e, y), high(x, y + e) - high(x, y - e)]; let l = g[0].hypot(g[1]); if l > 1e-4 { [-g[0] / l, -g[1] / l] } else { [0.0, 0.0] } };
    let mut sea = [0.0; 2];
    for i in 0..12 { for j in 0..12 {
        let (x, y) = (lo[0] + (hi[0] - lo[0]) * (i as f64 + 0.5) / 12.0, lo[1] + (hi[1] - lo[1]) * (j as f64 + 0.5) / 12.0);
        if inside(x, y, ring) { let f = falls(x, y, 6.0); sea[0] += f[0]; sea[1] += f[1]; }
    } }
    let l = sea[0].hypot(sea[1]);
    let sea = if l > 1e-6 { [sea[0] / l, sea[1] / l] } else { [0.0, -1.0] };
    let down = |x: f64, y: f64| { let f = falls(x, y, 12.0); if f[0] * sea[0] + f[1] * sea[1] > 0.7 { f } else { sea } };
    // how far from a place it is wet, going one way, from dry sand at `from` (m): in strides, then halved to a hand's breadth (each asks the page)
    let edge_at = |x: f64, y: f64, d: [f64; 2], from: f64, to: f64| {
        let w = |s: f64| wet(x + d[0] * s, y + d[1] * s);
        let mut dry = from;
        while !w(dry + 3.0) { dry += 3.0; if dry > to { return None; } }
        let mut far = dry + 3.0;
        for _ in 0..4 { let m = (dry + far) * 0.5; if w(m) { far = m } else { dry = m } }
        Some(far)
    };
    let any = |rnd: &mut Rnd| [rnd.from(lo[0], hi[0]), rnd.from(lo[1], hi[1])];

    // a canoe: which size, which design, how long and beamy (its own a little; no two are one tree)
    let shares: [f64; 4] = match ask.fleet { 1 => [0.18, 0.3, 0.36, 0.16], 2 => [0.0, 0.08, 0.42, 0.5], _ => [0.07, 0.2, 0.4, 0.33] };
    let pick = |rnd: &mut Rnd, shares: &[f64; 4]| {
        let mut r = rnd.one() * shares.iter().sum::<f64>();
        let k = [CANOE_LARGEST, CANOE_LARGE, CANOE, CANOE_SMALL].iter().zip(shares).find(|(_, s)| { r -= **s; r < 0.0 }).map_or(CANOE, |k| *k.0);
        // (most dugouts are bare wood: craft.rs DESIGNS, the first of them)
        let design = if k == CANOE_SMALL && rnd.one() < 0.45 { 0 } else { rnd.below(4) };
        let long = match k { CANOE_SMALL => rnd.from(0.8, 1.2), CANOE => rnd.from(0.82, 1.1), _ => rnd.from(0.93, 1.05) };
        (k, design, [long, rnd.from(0.94, 1.06), long.powf(0.7) * rnd.from(0.96, 1.04)])
    };
    let size = |k: u32, s: &[f64; 3]| { let c = kind(k).unwrap(); (c.long as f64 * s[0], c.beam as f64 * s[2]) };
    let r3 = |v: f64| (v * 1000.0).round() / 1000.0;
    let mut put = |what: u32, x: f64, y: f64, turn: f64, s: [f64; 3], at: f64| out.extend([what as f64, (x * 100.0).round() / 100.0, (y * 100.0).round() / 100.0, (turn * 10000.0).round() / 10000.0, r3(s[0]), r3(s[1]), r3(s[2]), at]);
    const ONE: [f64; 3] = [1.0; 3];
    const ASHORE: f64 = f64::NAN;

    // drawn up, in rows of one to five as the crews leave them: a row is of a size, or of the next to it
    let mut left = ask.beached;
    for _ in 0..ask.beached * 60 {
        if left == 0 { break; }
        let [x, y] = any(&mut rnd);
        if !inside(x, y, ring) || wet(x, y) { continue; }
        let d = down(x, y);
        // down the beach from there to where it is wet
        let Some(edge) = edge_at(x, y, d, 0.0, 78.0) else { continue };
        let first = pick(&mut rnd, &shares);
        let along = [-d[1], d[0]];
        let way = if rnd.one() < 0.5 { 1.0 } else { -1.0 };
        let row = left.min(1 + rnd.below(if first.0 == CANOE_LARGEST { 3 } else { 5 }) as usize);
        let (mut side, mut was) = (0.0, 0.0);
        for i in 0..row {
            let mut next = first;
            for _ in 0..if i == 0 { 0 } else { 6 } {
                next = pick(&mut rnd, &shares);
                if next.0 == first.0 || rnd.one() < 0.25 { break; }
            }
            let (k, design, s) = next;
            let (long, beam) = size(k, &s);
            if i > 0 { side += (was + beam) * 0.5 + rnd.from(0.35, 1.0); }
            was = beam;
            let up = match k { CANOE_LARGEST => rnd.from(1.0, 4.0), CANOE_LARGE => rnd.from(1.5, 6.0), CANOE => rnd.from(2.0, 9.0), _ => rnd.from(4.0, 18.0) };
            let (ax, ay) = (x + along[0] * way * side, y + along[1] * way * side);
            let Some(e) = edge_at(ax, ay, d, edge - 8.0, edge + 9.0) else { break };
            let back = e - up - long * 0.5;
            let (cx, cy) = (ax + d[0] * back, ay + d[1] * back);
            // (a hand off true; her bow is her model's -x)
            let turn = (-d[1]).atan2(-d[0]) + rnd.from(-0.09, 0.09);
            let p = Patch { x: cx, y: cy, d: [turn.cos(), turn.sin()], l: long * 0.5 + 0.4, w: beam * 0.5 + 0.12 };
            let stern = [cx - d[0] * long * 0.5, cy - d[1] * long * 0.5];
            if !inside(cx, cy, ring) || !inside(stern[0], stern[1], ring) || wet(cx, cy) || wet(stern[0], stern[1]) || taken.iter().any(|q| q.meets(&p)) { break; }
            taken.push(p);
            put(k * 16 + design, cx, cy, turn, s, ASHORE);
            left -= 1;
            // (a paddle or two by a dugout)
            if k == CANOE_SMALL && rnd.one() < 0.4 {
                let (u, v) = (rnd.from(-0.3, 0.3) * long, way * (beam * 0.5 + 0.3));
                let (px, py) = (cx + p.d[0] * u - p.d[1] * v, cy + p.d[1] * u + p.d[0] * v);
                if !wet(px, py) { put(PADDLE + 256 * rnd.below(4), px, py, turn + rnd.from(-0.4, 0.4), ONE, ASHORE); }
            }
        }
    }

    // afloat, heads to the swell, each on its own anchor: the big ones, which are not hauled out between trips; the wooden boats further out
    let ride = [shares[0] * 1.6, shares[1] * 1.6, shares[2], shares[3] * 0.35];
    for (many, boat) in [(ask.boats, true), (ask.afloat, false)] {
        let mut left = many;
        for n in 0..many * 80 {
            if left == 0 { break; }
            let [x, y] = any(&mut rnd);
            if !inside(x, y, ring) || !wet(x, y) { continue; }
            let (k, design, s) = if boat { let v = rnd.from(0.96, 1.04); (FISHING_BOAT, 0, [v, v, v]) } else { pick(&mut rnd, &ride) };
            let (c, (long, beam)) = (kind(k).unwrap(), size(k, &s));
            let deep = -high(x, y);
            // (beyond the breakers, where there is such water; else wherever she floats)
            if deep < if n < many * 55 { 2.0 } else { c.draught() as f64 * s[1] + 0.5 } { continue; }
            let turn = (-sea[1]).atan2(-sea[0]) + rnd.from(-0.35, 0.35);
            let p = Patch { x, y, d: [turn.cos(), turn.sin()], l: long * 0.5 + 3.0, w: beam * 0.5 + 2.5 };
            if taken.iter().any(|q| q.meets(&p)) { continue; }
            taken.push(p);
            put(if boat { k * 16 } else { k * 16 + design }, x, y, turn, s, SEA - c.moored() as f64 * s[1]);
            left -= 1;
        }
    }

    // smokers back from the water, one to three side by side (as at Chorkor); a fish seller's table by some, and a tank for the washing water
    // by every fourth
    let back = |x: f64, y: f64| !wet(x, y) && !wet(x + sea[0] * 12.0, y + sea[1] * 12.0);
    let clear = |taken: &[Patch], p: &Patch| !taken.iter().any(|q| q.meets(p));
    let (mut left, mut n) = (ask.smokers, 0);
    let shoreward = (-sea[1]).atan2(-sea[0]);
    for _ in 0..ask.smokers * 60 {
        if left == 0 { break; }
        let [x, y] = any(&mut rnd);
        let turn = shoreward + PI * 0.5 + rnd.from(-0.1, 0.1);
        let a = [turn.cos(), turn.sin()];
        for i in 0..left.min(1 + rnd.below(3) as usize) {
            let (cx, cy) = (x + a[0] * 2.7 * i as f64, y + a[1] * 2.7 * i as f64);
            let p = Patch { x: cx, y: cy, d: a, l: 1.3, w: 1.5 };
            if !inside(cx, cy, ring) || !back(cx, cy) || !clear(&taken, &p) { break; }
            taken.push(p);
            put(SMOKER, cx, cy, turn, ONE, ASHORE);
            left -= 1;
            n += 1;
            let mut by = |what: u32, off: f64, r: f64, turn: f64, aside: f64| {
                let (lx, ly) = (cx - sea[0] * off + a[0] * aside, cy - sea[1] * off + a[1] * aside);
                let q = Patch::round(lx, ly, r);
                if inside(lx, ly, ring) && !wet(lx, ly) && clear(&taken, &q) { taken.push(q); put(what, lx, ly, turn, ONE, ASHORE); }
            };
            if rnd.one() < 0.5 { by(TABLE, 2.6, 0.9, turn + rnd.from(-0.25, 0.25), 0.0); }
            if n % 4 == 0 { by(TANK, 3.6, 0.9, rnd.from(0.0, TAU), 1.6); }
        }
    }
    // umbrellas between, with a chair or three in their shade; a truck pusher's cart for every eight canoes, up the beach, waiting for the catch
    for (many, what, r) in [(ask.umbrellas, UMBRELLA, 1.6), ((ask.beached as f64 / 8.0).round() as usize, CART, 1.4)] {
        let mut left = many;
        for _ in 0..many * 60 {
            if left == 0 { break; }
            let [x, y] = any(&mut rnd);
            let p = Patch::round(x, y, r);
            if !inside(x, y, ring) || wet(x, y) || (what == CART && !back(x, y)) || !clear(&taken, &p) { continue; }
            taken.push(p);
            left -= 1;
            put(if what == UMBRELLA { what + rnd.below(2) } else { what }, x, y, rnd.from(0.0, TAU), ONE, ASHORE);
            if what == UMBRELLA {
                for _ in 0..rnd.below(4) { let (a, r) = (rnd.from(0.0, TAU), rnd.from(0.9, 1.3)); put(CHAIR, x + a.cos() * r, y + a.sin() * r, a + PI + rnd.from(-0.4, 0.4), ONE, ASHORE); }
            }
        }
    }
    landed(&mut out, &mut taken, ask.seed, |x, y| inside(x, y, ring) && !wet(x, y));
    out
}

/// what the canoes have brought in (catch.rs), by one in three of those drawn up: one to four pans of fish on the sand along her side or behind her stern, now
/// and then a heap, by a big one the big fish on a sheet. Its own numbers, and last: what else a beach has lies where it lay
fn landed(out: &mut Vec<f64>, taken: &mut Vec<Patch>, seed: u32, dry: impl Fn(f64, f64) -> bool) {
    let mut rnd = Rnd(hash32(seed ^ 0xf15));
    for i in 0..out.len() / ROW {
        let r: [f64; ROW] = std::array::from_fn(|k| out[i * ROW + k]);
        if r[0] >= THINGS as f64 || r[7].is_finite() || rnd.one() > 0.34 { continue; }
        let (k, d) = (r[0] as u32 / 16, [r[3].cos(), r[3].sin()]);
        let c = kind(k).unwrap();
        let (long, beam, big) = (c.long as f64 * r[4], c.beam as f64 * r[6], k == CANOE_LARGE || k == CANOE_LARGEST);
        let (side, mid) = (if rnd.one() < 0.5 { 1.0 } else { -1.0 }, rnd.from(-0.25, 0.25) * long);
        let lot = rnd.one();
        // (still in her, not landed yet: catch.rs lays that one out in the 14 m canoe's own axes)
        if k == CANOE && lot > 0.8 { out.extend([(CATCH + 256 * 4) as f64, r[1], r[2], r[3], r[4], r[5], r[6], f64::NAN]); continue; }
        let (what, many) = if big && lot < 0.25 { (5, 1) } else if lot < 0.45 { (3, 1) } else { (0, 1 + rnd.below(4)) };
        for n in 0..many {
            let (which, round) = if many == 1 && what > 0 { (what, if what == 5 { 1.5 } else { 1.15 }) } else { (rnd.below(3), 0.42) };
            // (along her side; where another lies close by her, behind her stern, up the sand)
            let (step, off) = (n as f64 * rnd.from(0.9, 1.15), round + rnd.from(0.25, 0.7));
            let ways = [(mid + step, side * (beam * 0.5 + off)), (long * 0.5 + 0.4 + off, side * (step - beam * 0.4))];
            let Some(p) = ways.iter().map(|(u, v)| Patch::round(r[1] + d[0] * u - d[1] * v, r[2] + d[1] * u + d[0] * v, round)).find(|p| dry(p.x, p.y) && !taken.iter().any(|q| q.meets(p))) else { continue };
            taken.push(p);
            // (a sheet lies along her, a pan any way)
            let turn = if which == 5 { r[3] + rnd.from(-0.2, 0.2) } else { rnd.from(0.0, TAU) };
            out.extend([(CATCH + 256 * which) as f64, (p.x * 100.0).round() / 100.0, (p.y * 100.0).round() / 100.0, (turn * 10000.0).round() / 10000.0, 1.0, 1.0, 1.0, f64::NAN]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a beach that falls 1 in 9 to the south, the sea from y = 0 on
    fn beach(fleet: u32, seed: u32) -> Vec<f64> {
        lay(&[[0.0, -140.0], [260.0, -140.0], [260.0, 60.0], [0.0, 60.0]], Ask { beached: 40, afloat: 14, boats: 2, smokers: 8, umbrellas: 6, fleet, seed }, |_, y| y / 9.0, |_, _| false)
    }
    #[test]
    fn a_beach_has_what_it_should() {
        for fleet in 0..3 {
            let mut count = [0usize; 9];
            let (mut ashore, mut afloat) = (0, 0);
            for seed in 1..9 {
                let l = beach(fleet, seed);
                let boats: Vec<(Patch, u32, bool)> = l.chunks_exact(ROW).filter(|r| r[0] < THINGS as f64).map(|r| {
                    let k = r[0] as u32 / 16;
                    let c = kind(k).unwrap();
                    (Patch { x: r[1], y: r[2], d: [r[3].cos(), r[3].sin()], l: c.long as f64 * r[4] * 0.5, w: c.beam as f64 * r[6] * 0.5 }, k, r[7].is_finite())
                }).collect();
                for (i, (p, k, on)) in boats.iter().enumerate() {
                    count[*k as usize] += 1;
                    if *on { afloat += 1 } else { ashore += 1 }
                    assert!(boats[..i].iter().all(|q| !q.0.meets(p)), "two in one place");
                    // (her bow is towards the sea: her model's -x)
                    assert!(-p.d[1] < -0.8, "bow to the sea: {:?}", p.d);
                    let bow = p.y - p.d[1] * p.l;
                    if *on { assert!(p.y < -5.0) } else { assert!(bow > 1.0 && p.y + p.d[1] * p.l < 61.0, "bow at {bow}") }
                }
            }
            // (the catch on dry sand, clear of the hulls, some on every beach)
            for seed in 1..9 {
                let l = beach(fleet, seed);
                let rows = |f: &dyn Fn(&[f64]) -> bool| l.chunks_exact(ROW).filter(|r| f(r)).map(|r| r.to_vec()).collect::<Vec<_>>();
                let (fish, hulls) = (rows(&|r| r[0] >= THINGS as f64 && (r[0] as u32 - THINGS) % 256 == 8 && (r[0] as u32 - CATCH) >> 8 != 4), rows(&|r| r[0] < THINGS as f64 && r[7].is_nan()));
                // (and what is in a canoe, where a canoe is)
                let aboard = rows(&|r| r[0] == (CATCH + 256 * 4) as f64);
                assert!(aboard.iter().all(|f| hulls.iter().any(|h| h[0] as u32 / 16 == CANOE && h[1..7] == f[1..7])), "a catch in no canoe");
                println!("  {} of the catch, {} in canoes", fish.len(), aboard.len());
                assert!(fish.len() > 5 && fish.iter().all(|r| r[2] / 9.0 > 0.15 && (r[0] as u32 - CATCH) >> 8 < 6), "{} of the catch", fish.len());
                for f in &fish { for h in &hulls {
                    let c = kind(h[0] as u32 / 16).unwrap();
                    let (dx, dy, d) = (f[1] - h[1], f[2] - h[2], [h[3].cos(), h[3].sin()]);
                    assert!((dx * d[0] + dy * d[1]).abs() > c.long as f64 * h[4] * 0.5 || (dy * d[0] - dx * d[1]).abs() > c.beam as f64 * h[6] * 0.5 + 0.4, "fish under a hull");
                } }
            }
            println!("fleet {fleet}: {ashore} ashore, {afloat} afloat of 320 and 128; dugouts {}, 14 m {}, large {}, purse-seiners {}, boats {}", count[5], count[0], count[6], count[7], count[8]);
            assert!(ashore > 290 && afloat > 115 && count[8] >= 14);
            assert!(fleet != 2 || count[7] == 0 && count[5] > count[6]);
        }
        assert_eq!(beach(0, 5).len(), beach(0, 5).len());
    }
}
