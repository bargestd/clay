//! What the place the listener is in does to a sound (docs/ENGINE-GAPS.md, "Sound indoors and behind walls"): a wall
//! between takes the highs off and some of the level (`behind`), and a room answers with a short echo (`Room`). How much
//! of each comes from rays in the game's own collision (wasm/accra-phys hearing.rs), in the block `Mixer::hear`:
//! how much is kept from the ear for each engine (0 .. 1), how shut in the ear is, how big the room (m).
//!
//! Cost: `behind` a one-pole corner and a gain per sound per block. The room: eight reads and writes a sample while the ear
//! is shut in, nothing in the open.
use crate::dsp::pole;
use crate::layout::*;

pub const HEAR_LEN: usize = ENG_CAP + 2;
pub const H_SHUT: usize = ENG_CAP;
pub const H_SIZE: usize = ENG_CAP + 1;

/// the corner (Hz) a sound kept back by `b` comes through with, and how much of its level is left
#[inline]
pub fn behind(b: f32) -> (f32, f32) {
    let b = b.clamp(0.0, 1.0);
    // (18 kHz nothing taken; 420 Hz all of it behind walls, as next door's music is mostly its bass; and 9 dB down)
    (18_000.0 * (420.0f32 / 18_000.0).powf(b), 1.0 - 0.65 * b)
}

const LINES: usize = 4;
/// the longest line (samples): 60 ms at 48 kHz
const LONG: usize = 2880;
/// the lines' lengths against each other: no two share a beat
const LENS: [f32; LINES] = [1.0, 0.831, 0.697, 0.573];

pub struct Room {
    buf: Vec<f32>,
    at: usize,
    len: [usize; LINES],
    lp: [f32; LINES],
    wet: f32,
    keep: f32,
    damp: f32,
    size: f32,
}

impl Room {
    pub fn new() -> Room {
        Room { buf: vec![0.0; LINES * LONG], at: 0, len: [LONG; LINES], lp: [0.0; LINES], wet: 0.0, keep: 0.0, damp: 0.3, size: 0.0 }
    }

    /// the echo of `n` samples added to them, by how shut in the ear is and how big its room is
    pub fn render(&mut self, l: &mut [f32], r: &mut [f32], n: usize, hear: &[f32; HEAR_LEN], rate: f32) {
        let (shut, size) = (hear[H_SHUT], hear[H_SIZE]);
        let to = if shut.is_finite() { shut.clamp(0.0, 1.0) * 0.32 } else { 0.0 };
        if to < 0.002 && self.wet < 0.002 {
            if self.wet > 0.0 {
                self.wet = 0.0;
                self.buf.fill(0.0);
                self.lp = [0.0; LINES];
            }
            return;
        }
        // (its lines are made for the room's size once, and again when it is quite another: a line changed as it sounds clicks)
        if self.wet == 0.0 || (size - self.size).abs() > self.size * 0.5 {
            self.size = size.clamp(1.0, 24.0);
            let longest = (self.size * 2.0 / 343.0 * 1.3 * rate).clamp(240.0, LONG as f32);
            for (n, k) in self.len.iter_mut().zip(LENS) {
                *n = (longest * k) as usize;
            }
            // (a hall rings longer than a room: 0.25 s to 1.1 s to fall by 60 dB)
            let rings = 0.25 + 0.035 * self.size;
            self.keep = 10f32.powf(-3.0 * longest / rate / rings).min(0.85);
            self.damp = pole(5200.0 - 90.0 * self.size, rate);
        }
        for i in 0..n {
            self.wet += (to - self.wet) * 0.0004;
            let x = (l[i] + r[i]) * 0.5;
            let mut o = [0.0f32; LINES];
            for k in 0..LINES {
                let v = self.buf[k * LONG + (self.at + LONG - self.len[k]) % LONG];
                self.lp[k] += self.damp * (v - self.lp[k]);
                o[k] = self.lp[k];
            }
            // (each line fed from all of them, half their sum taken from each: nothing gained going round)
            let half = (o[0] + o[1] + o[2] + o[3]) * 0.5;
            for k in 0..LINES {
                let v = x + (o[k] - half) * self.keep;
                self.buf[k * LONG + self.at] = if v.abs() < 1e-15 { 0.0 } else { v };
            }
            self.at = (self.at + 1) % LONG;
            l[i] += (o[0] - o[2]) * self.wet;
            r[i] += (o[1] - o[3]) * self.wet;
        }
    }
}

impl Default for Room {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ring(shut: f32, size: f32) -> Vec<f32> {
        let mut hear = [0.0; HEAR_LEN];
        hear[H_SHUT] = shut;
        hear[H_SIZE] = size;
        let mut m = Room::new();
        let mut out = Vec::new();
        for b in 0..750 {
            let (mut l, mut r) = ([0.0f32; 128], [0.0f32; 128]);
            // (a clap half a second in, once the room is up)
            if b == 187 {
                l[0] = 1.0;
                r[0] = 1.0;
            }
            m.render(&mut l, &mut r, 128, &hear, 48_000.0);
            out.extend_from_slice(&l);
        }
        out
    }
    fn power(v: &[f32]) -> f32 {
        v.iter().map(|x| x * x).sum()
    }

    #[test]
    fn a_room_answers_and_dies_away_and_the_open_does_not() {
        assert_eq!(power(&ring(0.0, 5.0)), 1.0, "in the open the clap alone");
        let at = 187 * 128;
        let (a, b) = (ring(1.0, 4.0), ring(1.0, 20.0));
        let tail = |v: &[f32], from: f32| power(&v[at + (from * 48_000.0) as usize..]);
        assert!(tail(&a, 0.002) > 1e-3, "{}", tail(&a, 0.002));
        assert!(tail(&a, 0.8) < tail(&a, 0.002) * 1e-4, "it dies away");
        assert!(tail(&b, 0.3) / tail(&b, 0.002) > tail(&a, 0.3) / tail(&a, 0.002), "a hall rings longer than a room");
        assert!(a.iter().chain(&b).all(|v| v.is_finite() && v.abs() <= 1.0));
    }

    #[test]
    fn a_wall_takes_the_highs() {
        assert!(behind(0.0).0 >= 17_999.0 && behind(0.0).1 == 1.0);
        assert!(behind(1.0).0 < 430.0 && behind(1.0).1 < 0.4 && behind(0.6).0 > behind(1.0).0);
    }
}
