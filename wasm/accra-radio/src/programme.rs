//! What a station plays at a time. A station runs on the clock, as a real one: the same song at the same point for the same time of day, whoever is listening. Its songs are
//! played in rounds: every song once a round, a jingle after every few, the round's length always the same, so what is on at any time is one division and one search away.
//! The order of a round is shuffled by the station's seed and the round's number: the songs are dealt into three hands that stay as they are, each shuffled by itself,
//! so that between a song and its return two thirds of the others are always played. Worked out once when a round begins, and never kept for more than one.
use crate::hash32;
use wasm_bindgen::prelude::*;

/// what a place in the round is: a song's number, or -1 - a jingle's
#[wasm_bindgen]
pub struct Programme {
    songs: Vec<f32>,
    jingles: Vec<f32>,
    /// a jingle after this many songs (0: none)
    every: usize,
    seed: u32,
    shuffled: bool,
    /// the round's length (s), and how far the station is ahead of the clock (the player's own songs, moved on by hand)
    round: f64,
    ahead: f64,
    /// the round worked out, its places in order and when each begins (one more: the end)
    of: i64,
    order: Vec<i32>,
    begins: Vec<f64>,
    now: usize,
    from: f64,
}

#[wasm_bindgen]
impl Programme {
    /// `songs`, `jingles`: their lengths (s), less what one laps over the next
    #[wasm_bindgen(constructor)]
    pub fn new(songs: &[f32], jingles: &[f32], every: usize, seed: u32, shuffled: bool) -> Programme {
        // (a length nobody knows is four minutes: the song's own end moves the station on)
        let good = |v: &f32| if v.is_finite() && *v > 0.5 { *v } else { 240.0 };
        let (songs, jingles): (Vec<f32>, Vec<f32>) = (songs.iter().map(good).collect(), jingles.iter().map(good).collect());
        let n = if every == 0 || jingles.is_empty() { 0 } else { songs.len() / every };
        let round = songs.iter().map(|v| *v as f64).sum::<f64>() + (0..n).map(|k| jingles[k % jingles.len()] as f64).sum::<f64>();
        Programme { songs, jingles, every, seed, shuffled, round, ahead: 0.0, of: i64::MIN, order: Vec::new(), begins: Vec::new(), now: 0, from: 0.0 }
    }

    /// Finds what is on at `t` (s since 1970): its song (`item`), how far into it (`from`) and how long it still has (`left`). False: the station has nothing
    pub fn at(&mut self, t: f64) -> bool {
        if self.songs.is_empty() {
            return false;
        }
        let u = t + self.ahead;
        let k = (u / self.round).floor();
        if k as i64 != self.of {
            self.deal(k as i64);
        }
        let into = (u - k * self.round).clamp(0.0, self.round);
        self.now = self.begins.partition_point(|b| *b <= into).clamp(1, self.order.len()) - 1;
        self.from = into - self.begins[self.now];
        true
    }

    #[wasm_bindgen(getter)]
    pub fn item(&self) -> i32 {
        self.order.get(self.now).copied().unwrap_or(0)
    }
    #[wasm_bindgen(getter)]
    pub fn from(&self) -> f64 {
        self.from
    }
    #[wasm_bindgen(getter)]
    pub fn left(&self) -> f64 {
        if self.order.is_empty() { 0.0 } else { self.begins[self.now + 1] - self.begins[self.now] - self.from }
    }
    #[wasm_bindgen(getter)]
    pub fn round(&self) -> f64 {
        self.round
    }

    /// Moves the station so that `item` is `from` s in at `t`: a song the player picks, one that ended before its time, the song that plays on when the list has changed.
    /// False: it has no such song
    pub fn hold(&mut self, item: i32, from: f64, t: f64) -> bool {
        if !self.at(t) {
            return false;
        }
        let Some(k) = self.order.iter().position(|o| *o == item) else { return false };
        self.ahead += self.begins[k] + from.min(self.begins[k + 1] - self.begins[k] - 0.01) - (self.begins[self.now] + self.from);
        self.at(t)
    }

    /// Moves it on to the next song (`by` 1) or back to the one before (-1) at `t`, from its beginning
    pub fn skip(&mut self, by: i32, t: f64) -> bool {
        if !self.at(t) {
            return false;
        }
        // (back, more than three seconds in: the song again)
        if by > 0 {
            self.ahead += self.left() + 1e-3;
        } else {
            let before = if self.from > 3.0 { 0.0 } else if self.now > 0 { self.begins[self.now] - self.begins[self.now - 1] } else { self.round - self.begins[self.order.len() - 1] };
            self.ahead -= self.from + before - 1e-3;
        }
        self.at(t)
    }

    /// the round's places, for a check
    pub fn places(&self) -> Vec<i32> {
        self.order.clone()
    }
}

impl Programme {
    fn deal(&mut self, round: i64) {
        self.of = round;
        let n = self.songs.len();
        let mut deck: Vec<i32> = (0..n as i32).collect();
        if self.shuffled && n > 1 {
            let mut s = hash32(self.seed ^ 0x9e37_79b9);
            let mix = |d: &mut [i32], s: &mut u32| {
                for i in (1..d.len()).rev() {
                    *s = hash32(s.wrapping_add(0x6d2b_79f5));
                    d.swap(i, (*s as u64 * (i as u64 + 1) >> 32) as usize);
                }
            };
            // (the hands, the same in every round; then each by itself, by the round)
            mix(&mut deck, &mut s);
            s = hash32(self.seed.wrapping_add(round as u32).wrapping_mul(0x9e37_79b1) ^ (round >> 32) as u32);
            let hands = n.min(3);
            for h in 0..hands {
                mix(&mut deck[h * n / hands..(h + 1) * n / hands], &mut s);
            }
        }
        self.order.clear();
        self.begins.clear();
        let (mut t, mut j) = (0.0f64, 0usize);
        let slots = if self.every == 0 || self.jingles.is_empty() { 0 } else { n / self.every };
        for (k, song) in deck.iter().enumerate() {
            self.order.push(*song);
            self.begins.push(t);
            t += self.songs[*song as usize] as f64;
            if slots > 0 && (k + 1) % self.every == 0 && j < slots {
                // (every round has the same jingles, begun further on each time)
                let which = ((j as i64 + round).rem_euclid(slots as i64) as usize) % self.jingles.len();
                self.order.push(-1 - which as i32);
                self.begins.push(t);
                t += self.jingles[which] as f64;
                j += 1;
            }
        }
        self.begins.push(self.round);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn songs(n: usize) -> Vec<f32> {
        (0..n).map(|k| 150.0 + (k * 37 % 90) as f32).collect()
    }

    /// everything played from `t` for `n` places
    fn play(p: &mut Programme, mut t: f64, n: usize) -> Vec<i32> {
        (0..n).map(|_| { assert!(p.at(t)); let i = p.item(); t += p.left() + 1e-4; i }).collect()
    }

    #[test]
    fn runs_on_the_clock() {
        let t = 1_798_800_000.0;
        let (mut a, mut b) = (Programme::new(&songs(20), &[6.0, 9.0], 4, 11, true), Programme::new(&songs(20), &[6.0, 9.0], 4, 11, true));
        for k in 0..2000 {
            let u = t + k as f64 * 61.7;
            a.at(u);
            // (asked the other way about: nothing depends on what was asked before)
            b.at(t + (1999 - k) as f64 * 977.0);
            b.at(u);
            assert_eq!((a.item(), a.from().to_bits()), (b.item(), b.from().to_bits()));
        }
        // ten seconds on is ten seconds further
        a.at(t);
        let (i, f, l) = (a.item(), a.from(), a.left());
        if l > 10.0 {
            a.at(t + 10.0);
            assert_eq!(a.item(), i);
            assert!((a.from() - f - 10.0).abs() < 1e-5);
        }
    }

    #[test]
    fn no_song_comes_back_soon() {
        for n in 1..40usize {
            for seed in 0..20 {
                let mut p = Programme::new(&songs(n), &[], 0, seed, true);
                let heard = play(&mut p, 1_798_800_000.0 + seed as f64 * 5000.0, n * 6);
                let (mut last, mut least) = (vec![-1i64; n], i64::MAX);
                for (k, s) in heard.iter().enumerate() {
                    let l = &mut last[*s as usize];
                    if *l >= 0 { least = least.min(k as i64 - *l); }
                    *l = k as i64;
                }
                assert!(last.iter().all(|l| *l >= 0), "every song is played");
                let want = if n < 3 { n } else { n - n.div_ceil(3) + 1 };
                assert!(least >= want as i64, "{n} songs, seed {seed}: one came back after {least}, wanted {want}");
            }
        }
    }

    #[test]
    fn rounds_differ_and_keep_their_length() {
        let mut p = Programme::new(&songs(12), &[5.0, 8.0, 3.0], 3, 5, true);
        let r = p.round();
        let mut seen = std::collections::HashSet::new();
        for k in 0..30 {
            p.at(r * (1000 + k) as f64 + 1.0);
            let sum: f64 = p.places().iter().map(|i| if *i < 0 { p.jingles[(-1 - i) as usize] } else { p.songs[*i as usize] } as f64).sum();
            assert!((sum - r).abs() < 1e-3);
            seen.insert(p.places());
        }
        assert!(seen.len() > 25);
    }

    #[test]
    fn in_order_held_and_skipped() {
        let mut p = Programme::new(&[100.0, 200.0, 300.0], &[], 0, 1, false);
        let t = 1_798_800_123.0;
        assert!(p.hold(1, 20.0, t));
        assert_eq!(p.item(), 1);
        assert!((p.from() - 20.0).abs() < 1e-4);
        p.at(t + 181.0);
        assert_eq!(p.item(), 2);
        p.skip(1, t + 200.0);
        assert_eq!(p.item(), 0);
        assert!(p.from() < 0.1);
        p.skip(-1, t + 201.0);
        assert_eq!(p.item(), 2);
        assert!(p.from() < 0.1);
        p.skip(-1, t + 211.0);
        assert_eq!(p.item(), 2);
        assert!(p.from() < 0.1);
        assert!(!p.hold(9, 0.0, t));
        assert!(!Programme::new(&[], &[], 0, 1, true).at(t));
    }
}
